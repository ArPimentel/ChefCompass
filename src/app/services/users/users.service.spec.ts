import { TestBed } from '@angular/core/testing';

import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(UsersService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});

describe('UsersService real ratings only', () => {
  it('demo examples never create a rating or comment count', () => {
    const service = TestBed.inject(UsersService);
    expect(service.exampleCommentsFor(42).every((c) => c.score === 0)).toBeTrue();
    expect(service.getCommentsByRecipeId(42).some((c) => c.demo)).toBeFalse();
    expect(service.averageRating(42)).toBe(0);
  });
});
