BEGIN;
-- CreateEnum
CREATE TYPE "RunStatus" AS ENUM ('ACTIVE', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "MessageRole" AS ENUM ('USER', 'ASSISTANT');

-- CreateEnum
CREATE TYPE "ToolStatus" AS ENUM ('STARTED', 'SUCCEEDED', 'FAILED', 'DENIED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ApprovalStage" AS ENUM ('REVIEW', 'HIGH_VALUE', 'STALE', 'CLAIMED', 'CLOSED');

-- CreateTable
CREATE TABLE "Conversation" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" TEXT NOT NULL DEFAULT 'New conversation',
    "updated_at" TIMESTAMP(3) NOT NULL,
    "state" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "Conversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentRun" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "client_message_id" UUID NOT NULL,
    "status" "RunStatus" NOT NULL DEFAULT 'ACTIVE',
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline" TIMESTAMP(3) NOT NULL,
    "finished_at" TIMESTAMP(3),
    "error_code" TEXT,
    "model" TEXT,
    "provider_turn" JSONB NOT NULL DEFAULT '[]',
    "usage" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "AgentRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Message" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "MessageRole" NOT NULL,
    "text" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Message_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToolInvocation" (
    "id" UUID NOT NULL,
    "run_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "sequence" INTEGER NOT NULL,
    "call_id" TEXT,
    "name" TEXT NOT NULL,
    "arguments" JSONB NOT NULL,
    "status" "ToolStatus" NOT NULL DEFAULT 'STARTED',
    "result" JSONB,
    "error_code" TEXT,
    "duration_ms" INTEGER,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ToolInvocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PendingAction" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "confirmation_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "quote" JSONB NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "stage" "ApprovalStage" NOT NULL DEFAULT 'REVIEW',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PendingAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Conversation_user_id_updated_at_idx" ON "Conversation"("user_id", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "Conversation_id_user_id_key" ON "Conversation"("id", "user_id");

-- CreateIndex
CREATE INDEX "AgentRun_conversation_id_started_at_idx" ON "AgentRun"("conversation_id", "started_at");

-- CreateIndex
CREATE UNIQUE INDEX "AgentRun_user_id_client_message_id_key" ON "AgentRun"("user_id", "client_message_id");

-- CreateIndex
CREATE UNIQUE INDEX "AgentRun_id_user_id_key" ON "AgentRun"("id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "Message_run_id_role_key" ON "Message"("run_id", "role");

-- CreateIndex
CREATE UNIQUE INDEX "ToolInvocation_run_id_sequence_key" ON "ToolInvocation"("run_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "PendingAction_confirmation_id_key" ON "PendingAction"("confirmation_id");

-- CreateIndex
CREATE INDEX "PendingAction_conversation_id_created_at_idx" ON "PendingAction"("conversation_id", "created_at");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgentRun" ADD CONSTRAINT "AgentRun_conversation_id_user_id_fkey" FOREIGN KEY ("conversation_id", "user_id") REFERENCES "Conversation"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Message" ADD CONSTRAINT "Message_run_id_user_id_fkey" FOREIGN KEY ("run_id", "user_id") REFERENCES "AgentRun"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolInvocation" ADD CONSTRAINT "ToolInvocation_run_id_user_id_fkey" FOREIGN KEY ("run_id", "user_id") REFERENCES "AgentRun"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingAction" ADD CONSTRAINT "PendingAction_conversation_id_user_id_fkey" FOREIGN KEY ("conversation_id", "user_id") REFERENCES "Conversation"("id", "user_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PendingAction" ADD CONSTRAINT "PendingAction_confirmation_id_user_id_fkey" FOREIGN KEY ("confirmation_id", "user_id") REFERENCES "OrderPreview"("id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- One durable, time-bounded agent turn per account, across conversations.
CREATE UNIQUE INDEX active_agent_turn ON "AgentRun" (user_id) WHERE status = 'ACTIVE';
CREATE UNIQUE INDEX current_approval ON "PendingAction" (user_id)
  WHERE stage IN ('REVIEW','HIGH_VALUE');

CREATE FUNCTION invalidate_approval() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "PendingAction" SET stage='STALE'
    WHERE user_id=NEW.user_id AND stage IN ('REVIEW','HIGH_VALUE');
  RETURN NEW;
END;
$$;
CREATE TRIGGER cart_approval AFTER UPDATE ON "Cart"
  FOR EACH ROW WHEN (NEW.revision <> OLD.revision) EXECUTE FUNCTION invalidate_approval();
CREATE TRIGGER profile_approval AFTER UPDATE ON "Profile"
  FOR EACH ROW WHEN (NEW.revision <> OLD.revision) EXECUTE FUNCTION invalidate_approval();
COMMIT;
