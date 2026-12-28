import { Field, Float, Int, ObjectType } from '@nestjs/graphql';
import { TransactionResponse } from '../wallet/transaction.response.js';

@ObjectType()
export class MonthlyStatsResponse {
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
export class AccountResponse {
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
export class UserResponse {
  @Field()
  name!: string;

  @Field(() => [AccountResponse])
  accounts!: AccountResponse[];

  @Field(() => [MonthlyStatsResponse])
  monthlyStats!: MonthlyStatsResponse[];
}
