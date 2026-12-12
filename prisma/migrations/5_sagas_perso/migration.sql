-- AlterTable
ALTER TABLE "Saga" ADD COLUMN     "ownerId" TEXT;

-- CreateTable
CREATE TABLE "UserSaga" (
    "userId" TEXT NOT NULL,
    "sagaId" TEXT NOT NULL,
    "name" TEXT,
    "total" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSaga_pkey" PRIMARY KEY ("userId","sagaId")
);

-- CreateTable
CREATE TABLE "UserBookSaga" (
    "userId" TEXT NOT NULL,
    "bookId" TEXT NOT NULL,
    "sagaId" TEXT,
    "position" INTEGER,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserBookSaga_pkey" PRIMARY KEY ("userId","bookId")
);

-- CreateIndex
CREATE INDEX "UserBookSaga_userId_sagaId_idx" ON "UserBookSaga"("userId", "sagaId");

-- AddForeignKey
ALTER TABLE "Saga" ADD CONSTRAINT "Saga_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSaga" ADD CONSTRAINT "UserSaga_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSaga" ADD CONSTRAINT "UserSaga_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "Saga"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBookSaga" ADD CONSTRAINT "UserBookSaga_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBookSaga" ADD CONSTRAINT "UserBookSaga_bookId_fkey" FOREIGN KEY ("bookId") REFERENCES "Book"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserBookSaga" ADD CONSTRAINT "UserBookSaga_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "Saga"("id") ON DELETE CASCADE ON UPDATE CASCADE;

