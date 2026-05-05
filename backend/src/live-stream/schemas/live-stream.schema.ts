import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export enum LiveStreamStatus {
  SCHEDULED = 'SCHEDULED',
  LIVE = 'LIVE',
  ENDED = 'ENDED',
}

@Schema({ timestamps: true })
export class LiveStream extends Document {
  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  roomId: string;

  @Prop({ enum: LiveStreamStatus, default: LiveStreamStatus.LIVE })
  status: LiveStreamStatus;

  @Prop({ type: Date, default: Date.now })
  startedAt: Date;

  @Prop({ type: Date })
  endedAt: Date;
}

export const LiveStreamSchema = SchemaFactory.createForClass(LiveStream);
