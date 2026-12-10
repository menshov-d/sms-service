import { Entity, PrimaryKey, Property } from '@mikro-orm/decorators/legacy';

@Entity()
export class TemplateParameter {
  @PrimaryKey()
  id: string = crypto.randomUUID();

  @Property()
  name!: string;

  @Property()
  templateKey!: string;

  @Property({ type: 'datetime' })
  createdAt = new Date();

  constructor(data?: Partial<TemplateParameter>) {
    if (data) Object.assign(this, data);
  }
}
