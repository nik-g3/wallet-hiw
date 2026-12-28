import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { UserResponse } from './user.response.js';
import { TransactionStatus } from '../generated/prisma/enums.js';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async getUser(name: string): Promise<UserResponse | null> {
    const user = await this.prisma.user.findFirst({
      where: { name },
      include: {
        accounts: {
          include: {
            outgoing: {
              include: {
                children: true,
              },
            },
            incoming: true,
          },
        },
      },
    });

    if (!user) {
      return null;
    }

    const monthly = new Map<
      string,
      {
        currency: string;
        month: string;
        income: number;
        expense: number;
        count: number;
      }
    >();

    const accounts = user.accounts.map((account) => {
      const currency = account.currency.trim();

      const transactions = [...account.outgoing, ...account.incoming].sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
      );

      const completed = transactions.filter(
        (transaction) => transaction.status === TransactionStatus.COMPLETED,
      );

      const balance = completed.reduce((sum, transaction) => {
        if (transaction.accountToId === account.id) {
          return sum + transaction.amount;
        }

        if (transaction.accountFromId === account.id) {
          return sum - transaction.amount;
        }

        return sum;
      }, 0);

      const activeHolds = account.outgoing
        .filter((transaction) => transaction.status === TransactionStatus.HELD)
        .reduce((sum, hold) => {
          const hasFailedChild = hold.children.some(
            (child) => child.status === TransactionStatus.FAILED,
          );

          if (hasFailedChild) {
            return sum;
          }

          const completedChildAmount = hold.children
            .filter((child) => child.status === TransactionStatus.COMPLETED)
            .reduce((childSum, child) => childSum + child.amount, 0);

          return sum + Math.max(hold.amount - completedChildAmount, 0);
        }, 0);

      for (const transaction of completed) {
        const month = transaction.createdAt.toISOString().slice(0, 7);
        const key = `${currency}:${month}`;

        const stats = monthly.get(key) ?? {
          currency,
          month,
          income: 0,
          expense: 0,
          count: 0,
        };

        stats.count += 1;

        if (transaction.accountToId === account.id) {
          stats.income += transaction.amount;
        }

        if (transaction.accountFromId === account.id) {
          stats.expense += transaction.amount;
        }

        monthly.set(key, stats);
      }

      return {
        id: account.id,
        currency,
        balance: Math.round(balance * 100) / 100,
        available: Math.round((balance - activeHolds) * 100) / 100,
        transactions: transactions.map((transaction) => ({
          amount: transaction.amount,
          createdAt: transaction.createdAt,
        })),
      };
    });

    const monthlyStats = [...monthly.values()]
      .sort((a, b) => {
        const currencyCompare = a.currency.localeCompare(b.currency);

        if (currencyCompare !== 0) {
          return currencyCompare;
        }

        return a.month.localeCompare(b.month);
      })
      .map((stats) => ({
        currency: stats.currency,
        month: stats.month,
        income: Math.round(stats.income * 100) / 100,
        expense: Math.round(stats.expense * 100) / 100,
        count: stats.count,
      }));

    return {
      name: user.name,
      accounts,
      monthlyStats,
    };
  }
}
