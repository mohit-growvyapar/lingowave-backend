import { Controller, Get, Post, Body, Param, UseGuards, Request } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { LessonsService } from './lessons.service';
import { CompleteLessonDto } from './dto/complete-lesson.dto';

@Controller('lessons')
export class LessonsController {
  constructor(private lessonsService: LessonsService) {}

  @UseGuards(JwtAuthGuard)
  @Get('chapters')
  getChapters(@Request() req) {
    return this.lessonsService.getChapters(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('chapters/:id')
  getChapterLessons(@Param('id') id: string, @Request() req) {
    return this.lessonsService.getChapterLessons(+id, req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('stats')
  getStats(@Request() req) {
    return this.lessonsService.getStats(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('progress')
  getUserProgress(@Request() req) {
    return this.lessonsService.getUserProgressForRestore(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/complete')
  completeLesson(
    @Request() req,
    @Param('id') id: string,
    @Body() body: CompleteLessonDto,
  ) {
    return this.lessonsService.completeLesson(
      req.user.id, +id, body.score, body.chapterId
    );
  }

  // Seed endpoints — admin-only, keep at bottom
  @UseGuards(AdminGuard)
  @Post('seed/chapter')
  createChapter(@Body() body: any) {
    return this.lessonsService.createChapter(body);
  }

  @UseGuards(AdminGuard)
  @Post('seed/lesson')
  createLesson(@Body() body: any) {
    return this.lessonsService.createLesson(body);
  }
}