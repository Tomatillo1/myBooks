-- CreateEnum
CREATE TYPE "FriendStatus" AS ENUM ('PENDING', 'DECLINED', 'ACCEPTED');

-- CreateTable
CREATE TABLE "Friendship" (
    "requesterId" TEXT NOT NULL,
    "addresseeId" TEXT NOT NULL,
    "status" "FriendStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acceptedAt" TIMESTAMP(3),
    "seenAt" TIMESTAMP(3),

    CONSTRAINT "Friendship_pkey" PRIMARY KEY ("requesterId","addresseeId")
);

-- CreateIndex
CREATE INDEX "Friendship_addresseeId_status_idx" ON "Friendship"("addresseeId", "status");

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_addresseeId_fkey" FOREIGN KEY ("addresseeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Accès seulement via l'appli (rôle propriétaire) : pas d'accès par l'API publique Supabase
ALTER TABLE "Friendship" ENABLE ROW LEVEL SECURITY;
-- Oubli de la migration 5 (sagas perso)
ALTER TABLE "UserSaga" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserBookSaga" ENABLE ROW LEVEL SECURITY;
