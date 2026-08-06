import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private usersRepository: Repository<User>,
  ) { }

  async findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOne({ where: { email } });
  }

  async findById(id: number): Promise<User | null> {
    return this.usersRepository.findOne({ where: { id } });
  }

  async create(data: Partial<User>): Promise<User> {
    const user = this.usersRepository.create(data);
    return this.usersRepository.save(user);
  }

  async update(id: number, data: Partial<User>): Promise<User | null> {
    await this.usersRepository.update(id, data);
    return this.findById(id);
  }

  /**
   * Atomic credit. A read-then-write loses updates when two grants land at the
   * same time; this pushes the arithmetic into the database.
   */
  async incrementCoins(id: number, delta: number): Promise<number | null> {
    await this.usersRepository.increment({ id }, 'coins', delta);
    const user = await this.findById(id);
    return user?.coins ?? null;
  }

  /**
   * Spends coins only if the balance covers it, as one conditional UPDATE, so
   * two concurrent spends cannot both pass the check and overdraw. Returns
   * false when the balance was insufficient.
   */
  async trySpendCoins(id: number, amount: number): Promise<boolean> {
    const result = await this.usersRepository
      .createQueryBuilder()
      .update(User)
      .set({ coins: () => 'coins - :amount' })
      .where('id = :id AND coins >= :amount', { id, amount })
      .execute();
    return (result.affected ?? 0) > 0;
  }

  async getLeaderboard(): Promise<any[]> {
    return this.usersRepository.find({
      select: ['id', 'name', 'xp', 'level', 'streakDays'],
      order: { xp: 'DESC' },
      take: 50,
    });
  }
}