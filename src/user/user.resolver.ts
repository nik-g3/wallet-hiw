import { Args, Query, Resolver } from '@nestjs/graphql';
import { UserService } from './user.service.js';
import { UserResponse } from './user.response.js';

@Resolver()
export class UserResolver {
  constructor(private readonly userService: UserService) {}

  @Query(() => UserResponse, { nullable: true })
  user(@Args('name', { type: () => String }) name: string) {
    return this.userService.getUser(name);
  }
}
