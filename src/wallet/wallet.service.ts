import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionStatus } from '../generated/prisma/enums.js';

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async deposit(accountId: number, amount: number) {
    if (amount <= 0) {
      throw new Error('Amount must be greater than zero');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.account.findUniqueOrThrow({
        where: { id: accountId },
      });

      return tx.transaction.create({
        data: {
          accountToId: accountId,
          amount,
          status: TransactionStatus.COMPLETED,
          createdAt: new Date(),
        },
      });
    });
  }

  async withdraw(accountId: number, amount: number) {
    if (amount <= 0) {
      throw new Error('Amount must be greater than zero');
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
      SELECT id
      FROM accounts
      WHERE id = ${accountId}
      FOR UPDATE
    `;

      await tx.account.findUniqueOrThrow({
        where: { id: accountId },
      });

      const completed = await tx.transaction.findMany({
        where: {
          OR: [{ accountFromId: accountId }, { accountToId: accountId }],
          status: TransactionStatus.COMPLETED,
        },
      });

      const balance = completed.reduce((sum, transaction) => {
        if (transaction.accountToId === accountId) {
          return sum + transaction.amount;
        }

        return sum - transaction.amount;
      }, 0);

      const holds = await tx.transaction.findMany({
        where: {
          accountFromId: accountId,
          status: TransactionStatus.HELD,
        },
        include: {
          children: true,
        },
      });

      const activeHolds = holds.reduce((sum, hold) => {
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

      const available = balance - activeHolds;

      if (available < amount) {
        throw new Error('Insufficient funds');
      }

      return tx.transaction.create({
        data: {
          accountFromId: accountId,
          amount,
          status: TransactionStatus.COMPLETED,
          createdAt: new Date(),
        },
      });
    });
  }

  async transfer(fromAccountId: number, toAccountId: number, amount: number) {
    if (amount <= 0) {
      throw new Error('Amount must be greater than zero');
    }

    if (fromAccountId === toAccountId) {
      throw new Error('Source and destination accounts must be different');
    }

    return this.prisma.$transaction(async (tx) => {
      const firstId = Math.min(fromAccountId, toAccountId);
      const secondId = Math.max(fromAccountId, toAccountId);

      await tx.$queryRaw`
        SELECT id
        FROM accounts
        WHERE id = ${firstId}
        FOR UPDATE
      `;

      await tx.$queryRaw`
        SELECT id
        FROM accounts
        WHERE id = ${secondId}
        FOR UPDATE
      `;

      const completed = await tx.transaction.findMany({
        where: {
          OR: [
            { accountFromId: fromAccountId },
            { accountToId: fromAccountId },
          ],
          status: TransactionStatus.COMPLETED,
        },
      });

      const balance = completed.reduce((sum, transaction) => {
        if (transaction.accountToId === fromAccountId) {
          return sum + transaction.amount;
        }

        return sum - transaction.amount;
      }, 0);

      const holds = await tx.transaction.findMany({
        where: {
          accountFromId: fromAccountId,
          status: TransactionStatus.HELD,
        },
        include: {
          children: true,
        },
      });

      const activeHolds = holds.reduce((sum, hold) => {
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

      if (balance - activeHolds < amount) {
        throw new Error('Insufficient funds');
      }

      return tx.transaction.create({
        data: {
          accountFromId: fromAccountId,
          accountToId: toAccountId,
          amount,
          status: TransactionStatus.COMPLETED,
          createdAt: new Date(),
        },
      });
    });
  }
}
