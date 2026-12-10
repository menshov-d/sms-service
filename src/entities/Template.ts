import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';

@Entity()
export class Template {
  @PrimaryKey()
  key!: string;

  @Property({ type: 'text' })
  body!: string;

  @Property({ default: true })
  active: boolean = true;

  @Property({ type: 'datetime' })
  createdAt = new Date();

  @Property({ type: 'datetime', onUpdate: () => new Date() })
  updatedAt = new Date();

  constructor(data?: Partial<Template>) {
    if (data) Object.assign(this, data);
  }
}
