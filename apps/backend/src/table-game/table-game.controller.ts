import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AdminAuthGuard } from '../auth/guards/admin-auth.guard';
import { ManagerOrOwnerGuard } from '../auth/guards/manager-or-owner.guard';
import { PublishedPartnerGuard } from '../auth/guards/published-partner.guard';
import type { PartnerJwtPayload } from '../auth/jwt-payload';
import {
  CreateTableGameGroupDto,
  ReviewTableGameQuestionDto,
  TableGameQuestionDto,
  TableGameScanDto,
  TableGameSettingsDto,
  TableGameTemplatesDto,
  UpdateTableGameQuestionDto,
} from './table-game.dto';
import { TableGameService } from './table-game.service';

type PartnerReq = { user: PartnerJwtPayload };

@Controller('table-game')
export class TableGameController {
  constructor(private readonly game: TableGameService) {}

  // ---- partner app: setup (owner and managers) ----
  @UseGuards(ManagerOrOwnerGuard)
  @Get('me')
  overview(@Req() req: PartnerReq) {
    return this.game.overview(req.user.sub);
  }

  @UseGuards(ManagerOrOwnerGuard)
  @Get('me/stats')
  stats(@Req() req: PartnerReq) {
    return this.game.stats(req.user.sub);
  }

  @UseGuards(ManagerOrOwnerGuard)
  @Put('me/settings')
  settings(@Req() req: PartnerReq, @Body() dto: TableGameSettingsDto) {
    return this.game.updateSettings(req.user.sub, dto);
  }

  @UseGuards(ManagerOrOwnerGuard)
  @Put('me/templates')
  templates(@Req() req: PartnerReq, @Body() dto: TableGameTemplatesDto) {
    return this.game.setTemplates(req.user.sub, dto.keys);
  }

  @UseGuards(ManagerOrOwnerGuard)
  @Post('me/questions')
  createQuestion(@Req() req: PartnerReq, @Body() dto: TableGameQuestionDto) {
    return this.game.createQuestion(req.user.sub, dto);
  }

  @UseGuards(ManagerOrOwnerGuard)
  @Patch('me/questions/:id')
  updateQuestion(@Req() req: PartnerReq, @Param('id') id: string, @Body() dto: UpdateTableGameQuestionDto) {
    return this.game.updateQuestion(req.user.sub, id, dto);
  }

  @UseGuards(ManagerOrOwnerGuard)
  @Delete('me/questions/:id')
  deleteQuestion(@Req() req: PartnerReq, @Param('id') id: string) {
    return this.game.deleteQuestion(req.user.sub, id);
  }

  // ---- partner app: Group Scan (any staff, published restaurants) ----
  @UseGuards(PublishedPartnerGuard)
  @Get('groups/today')
  todayGroups(@Req() req: PartnerReq) {
    return this.game.todayGroups(req.user);
  }

  @UseGuards(PublishedPartnerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('groups')
  createGroup(@Req() req: PartnerReq, @Body() dto: CreateTableGameGroupDto) {
    return this.game.createGroup(req.user, dto);
  }

  @UseGuards(PublishedPartnerGuard)
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @Post('groups/:id/scan')
  scan(@Req() req: PartnerReq, @Param('id') id: string, @Body() dto: TableGameScanDto) {
    return this.game.scanIntoGroup(req.user, id, dto.code);
  }

  // ---- admin portal: approve restaurants' own questions ----
  @UseGuards(AdminAuthGuard)
  @Get('admin/questions')
  adminQuestions(@Query('status') status?: string) {
    const s = status === 'APPROVED' || status === 'REJECTED' ? status : 'PENDING';
    return this.game.adminQuestions(s);
  }

  @UseGuards(AdminAuthGuard)
  @Post('admin/questions/:id/review')
  review(@Param('id') id: string, @Body() dto: ReviewTableGameQuestionDto) {
    return this.game.review(id, dto.approve, dto.reason);
  }
}
