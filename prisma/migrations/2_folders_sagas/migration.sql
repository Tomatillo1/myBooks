-- 2_folders_sagas — dossiers perso et sagas (Wikidata)

-- CreateEnum
CREATE TYPE "Visibility" AS ENUM ('FRIENDS', 'PRIVATE');
-- CreateTable
CREATE TABLE "Folder" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "visibility" "Visibility" NOT NULL DEFAULT 'FRIENDS',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Folder_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "FolderBook" (
    "folderId" TEXT NOT NULL,
    "userBookId" TEXT NOT NULL,
    "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FolderBook_pkey" PRIMARY KEY ("folderId","userBookId")
);
-- CreateTable
CREATE TABLE "Saga" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "author" TEXT,
    "total" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Saga_pkey" PRIMARY KEY ("id")
);
-- CreateTable
CREATE TABLE "SagaVolume" (
    "sagaId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "year" TEXT,
    "wikidataId" TEXT NOT NULL,
    "bookId" TEXT,
    "coverUrl" TEXT,
    "matchedAt" TIMESTAMP(3),
    CONSTRAINT "SagaVolume_pkey" PRIMARY KEY ("sagaId","position")
);
-- CreateTable
CREATE TABLE "BookSaga" (
    "bookId" TEXT NOT NULL,
    "sagaId" TEXT,
    "position" INTEGER,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BookSaga_pkey" PRIMARY KEY ("bookId")
);
-- CreateIndex
CREATE INDEX "Folder_userId_idx" ON "Folder"("userId");
-- CreateIndex
CREATE INDEX "FolderBook_userBookId_idx" ON "FolderBook"("userBookId");
-- CreateIndex
CREATE INDEX "BookSaga_sagaId_idx" ON "BookSaga"("sagaId");
-- AddForeignKey
ALTER TABLE "Folder" ADD CONSTRAINT "Folder_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "FolderBook" ADD CONSTRAINT "FolderBook_folderId_fkey" FOREIGN KEY ("folderId") REFERENCES "Folder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "FolderBook" ADD CONSTRAINT "FolderBook_userBookId_fkey" FOREIGN KEY ("userBookId") REFERENCES "UserBook"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "SagaVolume" ADD CONSTRAINT "SagaVolume_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "Saga"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "BookSaga" ADD CONSTRAINT "BookSaga_sagaId_fkey" FOREIGN KEY ("sagaId") REFERENCES "Saga"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Tables fermées à l API publique Supabase (seule l app y accède)
ALTER TABLE "Folder" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FolderBook" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Saga" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "SagaVolume" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BookSaga" ENABLE ROW LEVEL SECURITY;
