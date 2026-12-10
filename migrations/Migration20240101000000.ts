import { Migration } from '@mikro-orm/migrations';

/**
 * Базовая миграция: создаёт схему БД SMS-шлюза.
 * Колонки используют snake_case (UnderscoreNamingStrategy).
 */
export class Migration20240101000000 extends Migration {
    async up(): Promise<void> {
        this.addSql(`
      create table "template" (
        "key" varchar(255) not null,
        "body" text not null,
        "active" boolean not null default true,
        "created_at" timestamptz not null,
        "updated_at" timestamptz not null,
        constraint "template_pkey" primary key ("key")
      );
    `);

        this.addSql(`
      create table "template_parameter" (
        "id" varchar(255) not null,
        "name" varchar(255) not null,
        "template_key" varchar(255) not null,
        "created_at" timestamptz not null,
        constraint "template_parameter_pkey" primary key ("id")
      );
    `);
        this.addSql(
            'create index "template_parameter_template_key_index" on "template_parameter" ("template_key");'
        );

        this.addSql(`
      create table "sms" (
        "id" varchar(255) not null,
        "phone" varchar(255) not null,
        "content" text not null,
        "status" varchar(255) not null default 'pending',
        "smscount" int null,
        "message_id" varchar(255) null,
        "date_send" timestamptz null,
        "error" text null,
        "created_at" timestamptz not null,
        "updated_at" timestamptz not null,
        constraint "sms_pkey" primary key ("id")
      );
    `);
        this.addSql('create index "sms_phone_index" on "sms" ("phone");');
        this.addSql('create index "sms_status_index" on "sms" ("status");');
    }

    async down(): Promise<void> {
        this.addSql('drop table if exists "sms" cascade;');
        this.addSql('drop table if exists "template_parameter" cascade;');
        this.addSql('drop table if exists "template" cascade;');
    }
}
