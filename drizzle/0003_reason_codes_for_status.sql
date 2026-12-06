ALTER TYPE "public"."reason_code" ADD VALUE IF NOT EXISTS 'retracted' BEFORE 'disputed';--> statement-breakpoint
ALTER TYPE "public"."reason_code" ADD VALUE IF NOT EXISTS 'superseded' BEFORE 'disputed';--> statement-breakpoint
ALTER TYPE "public"."reason_code" ADD VALUE IF NOT EXISTS 'indirect' BEFORE 'strong';