import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Chapter } from './chapter.entity';
import { Lesson } from './lesson.entity';
import { UserProgress } from './user-progress.entity';
import { SpeakingProgress } from './speaking-progress.entity';
import { UsersService } from '../users/users.service';

@Injectable()
export class LessonsService {
  /**
   * Minimum percentage that counts as passing a lesson. Must match the app's
   * own pass mark (ScoreScreen `_ipa`, 60%) — if the server were stricter, a
   * lesson the user passed in the app would sync back as incomplete and be
   * lost on reinstall.
   */
  static readonly PASS_SCORE = 60;

  /** The shipped course is 45 chapters; nothing beyond it can be completed. */
  static readonly MAX_CHAPTER_ID = 45;
  static readonly MAX_LESSON_ID = 2000;

  constructor(
    @InjectRepository(Chapter)
    private chapterRepo: Repository<Chapter>,
    @InjectRepository(Lesson)
    private lessonRepo: Repository<Lesson>,
    @InjectRepository(UserProgress)
    private progressRepo: Repository<UserProgress>,
    @InjectRepository(SpeakingProgress)
    private speakingRepo: Repository<SpeakingProgress>,
    private usersService: UsersService,
  ) {}

  // Get all chapters with user progress
  async getChapters(userId: number) {
    const chapters = await this.chapterRepo.find({
      where: { isActive: true },
      order: { order: 'ASC' },
      relations: ['lessons'],
    });

    const progress = await this.progressRepo.find({ where: { userId } });

    return chapters.map((chapter, index) => {
      const chapterLessons = chapter.lessons || [];
      const completedLessons = progress.filter(
        p => p.chapterId === chapter.id && p.completed
      ).length;
      const xpEarned = progress
        .filter(p => p.chapterId === chapter.id)
        .reduce((sum, p) => sum + p.xpEarned, 0);
      const totalXp = chapterLessons.reduce((sum, l) => sum + l.xpReward, 0);
      const isUnlocked = index === 0 || this.isPrevChapterComplete(chapters[index - 1], progress);

      return {
        id: chapter.id,
        title: chapter.title,
        titleHindi: chapter.titleHindi,
        description: chapter.description,
        order: chapter.order,
        totalLessons: chapterLessons.length,
        completedLessons,
        xpEarned,
        totalXp,
        isUnlocked,
        isCompleted: completedLessons === chapterLessons.length && chapterLessons.length > 0,
      };
    });
  }

  private isPrevChapterComplete(prevChapter: Chapter, progress: UserProgress[]) {
    if (!prevChapter?.lessons) return false;
    const completed = progress.filter(
      p => p.chapterId === prevChapter.id && p.completed
    ).length;
    return completed === prevChapter.lessons.length;
  }

  // Get lessons in a chapter
  async getChapterLessons(chapterId: number, userId: number) {
    const chapter = await this.chapterRepo.findOne({
      where: { id: chapterId },
      relations: ['lessons'],
    });
    if (!chapter) throw new NotFoundException('Chapter not found');

    const progress = await this.progressRepo.find({ where: { userId, chapterId } });

    const lessons = (chapter.lessons || [])
      .sort((a, b) => a.order - b.order)
      .map((lesson, index) => {
        const lessonProgress = progress.find(p => p.lessonId === lesson.id);
        const prevCompleted = index === 0 || progress.find(
          p => p.lessonId === chapter.lessons[index - 1]?.id && p.completed
        );
        return {
          id: lesson.id,
          title: lesson.title,
          titleHindi: lesson.titleHindi,
          type: lesson.type,
          order: lesson.order,
          xpReward: lesson.xpReward,
          coinsReward: lesson.coinsReward,
          isUnlocked: index === 0 || !!prevCompleted,
          isCompleted: lessonProgress?.completed || false,
          score: lessonProgress?.score || 0,
        };
      });

    return { chapter, lessons };
  }

  // Complete a lesson
async completeLesson(
  userId: number,
  lessonId: number,
  score: number,
  chapterId?: number,
) {
  try {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    let lesson = await this.lessonRepo.findOne({ where: { id: lessonId } });

    if (!lesson) {
      const targetChapterId = chapterId || 1;

      // The course content ships inside the app, so unknown ids are backfilled
      // here as placeholders. Bound them to the real course: without this a
      // client could drive unlimited row creation with arbitrary ids.
      if (
        !Number.isInteger(lessonId) ||
        lessonId < 1 ||
        lessonId > LessonsService.MAX_LESSON_ID ||
        !Number.isInteger(targetChapterId) ||
        targetChapterId < 1 ||
        targetChapterId > LessonsService.MAX_CHAPTER_ID
      ) {
        throw new BadRequestException('Unknown lesson');
      }

      // ── Create chapter if not exists ──────────────────
      const chapter = await this.chapterRepo.findOne({
        where: { id: targetChapterId }
      });

      if (!chapter) {
        console.log(`Creating placeholder chapter: id=${targetChapterId}`);
        await this.chapterRepo
          .createQueryBuilder()
          .insert()
          .into('chapters')
          .values({
            id: targetChapterId,
            title: `Chapter ${targetChapterId}`,
            titleHindi: `अध्याय ${targetChapterId}`,
            description: `Chapter ${targetChapterId}`,
            order: targetChapterId,
            xpReward: 280,
            isActive: true,
          })
          .orIgnore()
          .execute();
        console.log(`Chapter created: id=${targetChapterId}`);
      }

      // ── Create lesson using QueryBuilder ──────────────
      console.log(`Creating placeholder lesson: id=${lessonId}`);
      await this.lessonRepo
        .createQueryBuilder()
        .insert()
        .into('lessons')
        .values({
          id: lessonId,
          title: `Lesson ${lessonId}`,
          titleHindi: `पाठ ${lessonId}`,
          type: 'lesson',
          xpReward: 20,
          coinsReward: 0,
          chapterId: targetChapterId,
          order: lessonId,
          isActive: true,
        })
        .orIgnore()
        .execute();
      console.log(`Lesson created: id=${lessonId}`);

      // ── Fetch the created lesson ───────────────────────
      lesson = await this.lessonRepo.findOne({ where: { id: lessonId } });
      if (!lesson) throw new Error(`Failed to create lesson ${lessonId}`);
    }

    let progress = await this.progressRepo.findOne({
      where: { userId, lessonId },
    });
    const isFirstCompletion = !progress?.completed;

    // Passing is the only thing that completes a lesson, for every lesson type.
    // A first attempt on a `lesson` used to be marked complete whatever the
    // score, so a failed run still counted and unlocked what followed.
    const passed = score >= LessonsService.PASS_SCORE;

    if (progress) {
      progress.timesAttempted += 1;
      progress.score = Math.max(progress.score, score);
      if (!progress.completed && passed) {
        progress.completed = true;
        progress.xpEarned = lesson.xpReward;
        progress.coinsEarned = lesson.coinsReward;
      }
      await this.progressRepo.save(progress);
    } else {
      const completed = passed;
      progress = this.progressRepo.create({
        userId,
        lessonId,
        chapterId: chapterId || lesson.chapterId,
        score,
        completed,
        timesAttempted: 1,
        xpEarned: completed ? lesson.xpReward : 0,
        coinsEarned: completed ? lesson.coinsReward : 0,
      });
      await this.progressRepo.save(progress);
    }

    if (isFirstCompletion && progress.completed) {
      const newXp = user.xp + lesson.xpReward;
      const newLevel = Math.floor(newXp / 500) + 1;
      await this.usersService.update(userId, {
        xp: newXp,
        level: newLevel,
        coins: user.coins + lesson.coinsReward,
      });
    }

    return {
      completed: progress.completed,
      score,
      xpEarned: progress.completed && isFirstCompletion ? lesson.xpReward : 0,
      coinsEarned: progress.completed && isFirstCompletion ? lesson.coinsReward : 0,
      message: progress.completed ? 'Lesson completed! 🎉' : 'Keep practicing!',
    };
  } catch (error) {
    console.error('Error completing lesson:', error);
    throw error;
  }
}

  // Get user stats
  async getStats(userId: number) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');

    const completedLessons = await this.progressRepo.count({
      where: { userId, completed: true },
    });

    return {
      xp: user.xp,
      level: user.level,
      coins: user.coins,
      streakDays: user.streakDays,
      completedLessons,
    };
  }

  // Seed chapter
  async createChapter(data: Partial<Chapter>) {
    const chapter = this.chapterRepo.create(data);
    return this.chapterRepo.save(chapter);
  }

  // Seed lesson
  async createLesson(data: Partial<Lesson>) {
    const lesson = this.lessonRepo.create(data);
    return this.lessonRepo.save(lesson);
  }

 async getUserProgressForRestore(userId: number) {
  return this.progressRepo.find({
    where: { userId },
  });
}

  // ── Speaking practice (v2.0) ──────────────────────────────────────────────

  // Upsert a speaking completion for a lesson. Idempotent: repeat practice
  // bumps timesPracticed and keeps the best score.
  async completeSpeaking(
    userId: number,
    chapterId: number,
    lessonId: number,
    score = 0,
  ) {
    let record = await this.speakingRepo.findOne({
      where: { userId, chapterId, lessonId },
    });

    if (record) {
      record.timesPracticed += 1;
      record.bestScore = Math.max(record.bestScore, score);
      record.completed = true;
      await this.speakingRepo.save(record);
    } else {
      record = this.speakingRepo.create({
        userId,
        chapterId,
        lessonId,
        completed: true,
        bestScore: score,
        timesPracticed: 1,
      });
      await this.speakingRepo.save(record);
    }

    return { success: true, chapterId, lessonId, bestScore: record.bestScore };
  }

  // Full list for restore-on-login on a fresh device.
  async getSpeakingProgress(userId: number) {
    return this.speakingRepo.find({
      where: { userId, completed: true },
      select: ['chapterId', 'lessonId', 'bestScore', 'timesPracticed'],
    });
  }
}