import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import { RoomServiceClient, AccessToken } from 'livekit-server-sdk';
import { LiveStream, LiveStreamStatus } from './schemas/live-stream.schema';

@Injectable()
export class LiveStreamService {
  private roomService: RoomServiceClient;
  private apiKey: string;
  private apiSecret: string;
  private apiUrl: string;

  constructor(
    @InjectModel(LiveStream.name) private liveStreamModel: Model<LiveStream>,
    private configService: ConfigService,
  ) {
    this.apiUrl = this.configService.get<string>(
      'LIVEKIT_API_URL',
      'wss://shopla-live-0rxcxzz9.livekit.cloud',
    );
    this.apiKey = this.configService.get<string>('LIVEKIT_API_KEY', 'devkey');
    this.apiSecret = this.configService.get<string>('LIVEKIT_API_SECRET', 'supersecret12345');

    this.roomService = new RoomServiceClient(this.apiUrl, this.apiKey, this.apiSecret);
  }

  private ensureLivekitConfig() {
    if (!this.apiUrl || !this.apiKey || !this.apiSecret) {
      throw new BadRequestException('LiveKit config is incomplete.');
    }
  }

  private async buildBroadcasterToken(roomId: string, identity: string): Promise<string> {
    const at = new AccessToken(this.apiKey, this.apiSecret, {
      identity,
      name: 'Streamer (Seller)',
      metadata: JSON.stringify({ role: 'seller' }),
    });

    at.addGrant({
      roomJoin: true,
      room: roomId,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin: true,
    });

    return at.toJwt();
  }

  async startStream(title: string) {
    this.ensureLivekitConfig();

    const roomId = `room-demo-${Date.now()}`;

    try {
      await this.roomService.createRoom({
        name: roomId,
        emptyTimeout: 10 * 60,
        maxParticipants: 10000,
      });
    } catch (err) {
      console.error(err);
    }

    const stream = new this.liveStreamModel({
      title: title || 'Jonli efir',
      roomId: roomId,
      status: LiveStreamStatus.LIVE,
    });

    await stream.save();

    const token = await this.buildBroadcasterToken(roomId, 'seller-demo-id');

    return {
      stream,
      token,
      wsUrl: this.apiUrl,
    };
  }

  async getActiveStreams() {
    return this.liveStreamModel
      .find({ status: LiveStreamStatus.LIVE })
      .sort({ startedAt: -1 })
      .lean();
  }

  async joinStream(identity: string, displayName: string | null, streamId: string) {
    this.ensureLivekitConfig();

    const stream = await this.liveStreamModel.findById(streamId);
    if (!stream || stream.status !== LiveStreamStatus.LIVE) {
      throw new BadRequestException('Stream is not active');
    }

    const name = displayName?.trim() || `Viewer ${Math.floor(Math.random() * 900) + 100}`;

    const at = new AccessToken(this.apiKey, this.apiSecret, {
      identity,
      name,
    });

    at.addGrant({
      roomJoin: true,
      room: stream.roomId,
      canPublish: true, // Allow raising hand/audio if approved
      canSubscribe: true,
      canPublishData: true,
    });

    return {
      stream,
      token: await at.toJwt(),
      wsUrl: this.apiUrl,
    };
  }
}
