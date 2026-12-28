import { Args, Float, Int, Mutation, Resolver } from '@nestjs/graphql';
import { WalletService } from './wallet.service.js';
import { TransactionResponse } from './transaction.response.js';

@Resolver()
export class WalletResolver {
  constructor(private readonly walletService: WalletService) {}

  @Mutation(() => TransactionResponse)
  deposit(
    @Args('accountId', { type: () => Int }) accountId: number,
    @Args('amount', { type: () => Float }) amount: number,
  ) {
    return this.walletService.deposit(accountId, amount);
  }

  @Mutation(() => TransactionResponse)
  withdraw(
    @Args('accountId', { type: () => Int }) accountId: number,
    @Args('amount', { type: () => Float }) amount: number,
  ) {
    return this.walletService.withdraw(accountId, amount);
  }

  @Mutation(() => TransactionResponse)
  transfer(
    @Args('fromAccountId', { type: () => Int }) fromAccountId: number,
    @Args('toAccountId', { type: () => Int }) toAccountId: number,
    @Args('amount', { type: () => Float }) amount: number,
  ) {
    return this.walletService.transfer(fromAccountId, toAccountId, amount);
  }
}
