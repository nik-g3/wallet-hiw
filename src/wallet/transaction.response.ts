import { Field, Float, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class TransactionResponse {
  @Field(() => Float)
  amount!: number;

  @Field()
  createdAt!: Date;
}
