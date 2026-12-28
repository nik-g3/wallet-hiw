import {
  Field,
  Float,
  Int,
  ObjectType,
  Query,
  Resolver,
  Args,
} from '@nestjs/graphql';
import { PrismaService } from './prisma/prisma.service.js';

@ObjectType()
class TransactionResponse {
  @Field(() => Float)
  amount!: number;

  @Field()
  createdAt!: Date;
}

@ObjectType()
class MonthlyStatsResponse {
  @Field()
  currency!: string;

  @Field()
  month!: string;

  @Field(() => Float)
  income!: number;

  @Field(() => Float)
  expense!: number;

  @Field(() => Int)
  count!: number;
}

@ObjectType()
class AccountResponse {
  @Field(() => Int)
  id!: number;

  @Field()
  currency!: string;

  @Field(() => Float)
  balance!: number;

  @Field(() => Float)
  available!: number;

  @Field(() => [TransactionResponse])
  transactions!: TransactionResponse[];
}

@ObjectType()
class UserResponse {
  @Field()
  name!: string;

  @Field(() => [AccountResponse])
  accounts!: AccountResponse[];

  @Field(() => [MonthlyStatsResponse])
  monthlyStats!: MonthlyStatsResponse[];
}

@Resolver()
export class AppResolver {
  constructor(private readonly prisma: PrismaService) {}

  @Query(() => String)
  ping(): string {
    return 'pong';
  }

  @Query(() => UserResponse, { nullable: true })
  async user(
    @Args('name', { type: () => String }) name: string,
  ): Promise<UserResponse | null> {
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

      const transactions = [
        ...account.outgoing,
        ...account.incoming,
      ].sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
      );

      const completed = transactions.filter(
        (transaction) => transaction.status === 'COMPLETED',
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
        .filter((transaction) => transaction.status === 'HELD')
        .reduce((sum, hold) => {
          const hasFailedChild = hold.children.some(
            (child) => child.status === 'FAILED',
          );

          if (hasFailedChild) {
            return sum;
          }

          const completedChildAmount = hold.children
            .filter((child) => child.status === 'COMPLETED')
            .reduce(
              (childSum, child) => childSum + child.amount,
              0,
            );

          return sum + Math.max(hold.amount - completedChildAmount, 0);
        }, 0);

      for (const transaction of completed) {
        const month = transaction.createdAt
          .toISOString()
          .slice(0, 7);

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
        available:
          Math.round((balance - activeHolds) * 100) / 100,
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