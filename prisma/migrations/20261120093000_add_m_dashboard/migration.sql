-- Konfigurasi dashboard per role.
-- Hanya membuat tabel baru; tabel existing tidak diubah.

CREATE TABLE "m_dashboard" (
    "id" UUID NOT NULL,
    "m_role_id" UUID,
    "nama_dashboard" VARCHAR(150) NOT NULL,
    "deskripsi" TEXT,
    "config" JSONB NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "m_dashboard_pkey" PRIMARY KEY ("id")
);

-- Satu konfigurasi untuk satu role; m_role_id NULL = konfigurasi global.
CREATE UNIQUE INDEX "m_dashboard_m_role_id_key" ON "m_dashboard"("m_role_id");

ALTER TABLE "m_dashboard"
  ADD CONSTRAINT "m_dashboard_m_role_id_fkey"
  FOREIGN KEY ("m_role_id") REFERENCES "m_role"("id")
  ON DELETE CASCADE ON UPDATE NO ACTION;
