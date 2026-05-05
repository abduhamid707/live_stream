import { Controller, Post, Get, Body, Param, Query } from '@nestjs/common';
import { LiveStreamService } from './live-stream.service';

@Controller('live')
export class LiveStreamController {
  constructor(private readonly liveService: LiveStreamService) {}

  @Post('start')
  startStream(@Body('title') title: string) {
    return this.liveService.startStream(title);
  }

  @Get('active')
  getActiveStreams() {
    return this.liveService.getActiveStreams();
  }

  @Get(':id/join')
  joinStream(
    @Param('id') streamId: string,
    @Query('displayName') displayName?: string,
  ) {
    const identity = `guest_${Date.now()}`;
    return this.liveService.joinStream(identity, displayName || null, streamId);
  }
}
