# Implementation Plan - SQLite Cloud Backups (Firestore + Firebase Storage)

This plan details the design for backing up the SQLite database to the cloud (Firebase Storage) with metadata tracking in Firestore, plan-based feature toggle controls, and an automatic rotation policy (limiting to the last 5 backups per business).

## User Review Required

> [!IMPORTANT]
> - **File/Database Naming**: Rename database references from `hafizsons_pos_db` to `flowsaas_pos_db` (this includes filenames like `flowsaas_pos_db.db` / `flowsaas_pos_db.txt` and native path variables).
> - **Collection Naming**: Metadata will be stored in a Firestore collection named `cloudbackups`.
> - **Feature Flags**: We will restrict this feature via `features.cloudBackup`. If `features.cloudBackup` is `false`, the cloud backup option will display as locked/disabled.
> - **Storage Space & Rotation Limit**: We will enforce a limit of **5 backups** per business. When a 6th backup is triggered, the oldest backup file in Firebase Storage and its corresponding Firestore metadata record in `cloudbackups` will be permanently deleted (First-In-First-Out rotation).
> - **Restore flow**: Restoring from a cloud backup will fetch the file from Firebase Storage, download it into the browser memory, write it into the local IndexedDB/native storage, and trigger an automatic application reload.

## Proposed Architecture

```mermaid
sequenceDiagram
    participant User as User (Config Modal)
    participant FS as Firestore (cloudbackups)
    participant Storage as Firebase Storage
    participant LocalDB as Local IndexedDB / SQLite

    User->>LocalDB: Read DB as Binary Blob
    User->>FS: Query current backups count for businessId
    alt Backups count >= 5
        User->>Storage: Delete oldest backup file
        User->>FS: Delete oldest backup metadata doc
    end
    User->>Storage: Upload new .db file
    User->>FS: Add metadata doc (size, url, timestamp)
    Note over User,FS: List of backups updated in UI
```

## Proposed Changes

### Component 1: SQLite Service Renaming & Extensions

#### [MODIFY] [sqliteService.ts](file:///d:/hafizsons/admin/src/services/sqliteService.ts)
- Rename database name from `hafizsons_pos_db` to `flowsaas_pos_db`.
- Rename exported file names to `flowsaas_pos_db.db` and `flowsaas_pos_db.txt`.
- Update native app storage path to target `flowsaas_pos_dbSQLite.db`.
- Add a helper method `getDatabaseBlob()` that fetches the SQLite database (IndexedDB array buffer on web, native cache file on Capacitor) and converts it to a standard JavaScript `Blob` for uploading.

---

### Component 2: Cloud Backup Core Logic

#### [NEW] [cloudBackupService.ts](file:///d:/hafizsons/admin/src/services/cloudBackupService.ts)
Create a service that manages Firestore & Storage operations:
- `backupDatabaseToCloud(businessId: string, email: string): Promise<void>`
  - Get database blob from `sqliteService`.
  - Fetch existing backups from `cloudbackups` collection for this `businessId` sorted by `createdAt` ascending.
  - If length >= 5, identify the oldest records. Delete their actual files in Firebase Storage and delete their Firestore documents.
  - Upload the new blob to Firebase Storage at `backups/${businessId}/${Date.now()}_flowsaas.db`.
  - Save the metadata in Firestore collection `cloudbackups`:
    ```typescript
    {
      businessId: string;
      storagePath: string; // e.g. backups/biz_xyz/1719220000_flowsaas.db
      fileName: string; // e.g. Backup_24_Jun_2026_12_30.db
      fileSize: number;
      createdBy: string; // User email
      createdAt: FieldValue.serverTimestamp();
    }
    ```
- `listCloudBackups(businessId: string): Promise<BackupRecord[]>`
  - Queries `cloudbackups` collection filtered by `businessId`, ordered by `createdAt` desc.
- `restoreFromCloudBackup(backupRecord: BackupRecord): Promise<void>`
  - Fetch the file download URL from Storage.
  - Download the file as `Blob`.
  - Call `sqliteService.restoreDatabase(file)`.

---

### Component 3: Configuration Modal UI

#### [MODIFY] [LocalServerConfigModal.tsx](file:///d:/hafizsons/admin/src/components/layout/LocalServerConfigModal.tsx)
- Check `features.cloudBackup` toggle. If `false`, keep "Flowsaas Backup" locked. If `true`, enable the button and display a list of recent cloud backups underneath it (showing Date, Time, Size, and Restored action).
- Add loading spinners for backups creation and restoring.

---

### Component 4: Plan Activation Integration

#### [MODIFY] [PlanActivation.tsx](file:///d:/hafizsons/admin/src/pages/PlanActivation.tsx)
- Verify `cloudBackup` feature is linked properly in the "Firebase Cloud Backup" toggle button (this controls the `features.cloudBackup` Boolean saved inside the business tenant document).

---

### Component 5: Security Rules

#### [MODIFY] Firebase Storage Rules
- Allow read/write access to `backups/${businessId}/*` only if the authenticated user's `businessId` matches.

#### [MODIFY] Firebase Firestore Rules
- Allow read/write access to `cloudbackups` only if user is logged in and belongs to that businessId.

## Verification Plan

### Manual Verification
1. Open [PlanActivation.tsx](file:///d:/hafizsons/admin/src/pages/PlanActivation.tsx) -> activate a plan with "Firebase Cloud Backup" toggled **OFF** -> verify option is locked/disabled in the modal.
2. Activate a plan with "Firebase Cloud Backup" toggled **ON** -> verify option is enabled.
3. Click "Backup to Cloud" 6 times:
   - Check Firebase Storage console to verify there are only 5 backup files remaining.
   - Check Firestore console to verify only 5 metadata records exist in the `cloudbackups` collection.
   - Verify the oldest backup was deleted.
4. Select one of the cloud backups in the list, click "Restore", verify the database overwrites local state and reloads successfully.
