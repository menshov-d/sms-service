import { Entity, PrimaryKey, Property, Enum } from '@mikro-orm/decorators/legacy';
import { SmsStatus } from '../types';

@Entity()
export class Sms {
  @PrimaryKey()
  id: string = crypto.randomUUID();

  @Property()
  phone!: string;

  @Property({ type: 'text' })
  content!: string;

  @Enum({ items: () => Object.values(SmsStatus), default: SmsStatus.PENDING })
  status: SmsStatus = SmsStatus.PENDING;

  @Property({ nullable: true })
  smscount?: number;

  @Property({ nullable: true })
  messageId?: string;

  @Property({ type: 'datetime', nullable: true })
  dateSend?: Date;

  @Property({ type: 'text', nullable: true })
  error?: string;

  @Property({ type: 'datetime' })
  createdAt = new Date();

  @Property({ type: 'datetime', onUpdate: () => new Date() })
  updatedAt = new Date();

  constructor(data?: Partial<Sms>) {
    if (data) Object.assign(this, data);
  }
}
