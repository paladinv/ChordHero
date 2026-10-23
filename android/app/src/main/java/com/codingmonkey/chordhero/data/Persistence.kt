package com.codingmonkey.chordhero.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.TypeConverter
import androidx.room.TypeConverters
import androidx.room.Upsert
import androidx.room.withTransaction
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import java.util.UUID

@Entity(tableName = "student_profiles")
data class StudentProfileEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val name: String,
    val isSelected: Boolean = false,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "chord_progress", primaryKeys = ["profileId", "chordId"])
data class ChordProgressEntity(
    val profileId: String,
    val chordId: String,
    val favorite: Boolean = false,
    val lastViewedAt: Long? = null,
    val note: String = "",
    val seconds: Int = 0,
    val repetitions: Int = 0,
    val misses: Int = 0,
    val strength: Int = 1,
    val nextReviewAt: Long? = null,
)

@Entity(tableName = "custom_practice_packs")
data class CustomPracticePackEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val title: String,
    val description: String,
    val keyCenter: String,
    val focus: String,
    val rightHandPattern: String,
    val chordIds: List<String>,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "song_library_collections")
data class SongLibraryEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val profileId: String,
    val name: String,
    val description: String = "",
    val songIds: List<String> = emptyList(),
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
    val isQueue: Boolean = false,
    val resumeSongId: String? = null,
    val resumeVariationId: String? = null,
    val targetDurationMinutes: Int = 30,
    val capoChangesJson: String = "[]",
    val tuningChangesJson: String = "[]",
    val archivedAt: Long? = null,
    val transitionBreakSeconds: Int = 30,
    val localRole: String = "owner",
    val setlistEntriesJson: String = "[]",
)

@Entity(tableName = "custom_song_records")
data class CustomSongEntity(
    @PrimaryKey val id: String,
    val profileId: String,
    val songJson: String,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "imported_song_records")
data class ImportedSongEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val profileId: String,
    val title: String,
    val artist: String,
    val sourceUrl: String,
    val notes: String = "",
    val importedAt: Long = System.currentTimeMillis(),
    val archivedAt: Long? = null,
    val rightsStatus: String = "unknown",
    val rightsEvidence: String = "",
)

@Entity(tableName = "song_practice_records", primaryKeys = ["profileId", "songId"])
data class SongPracticeEntity(
    val profileId: String,
    val songId: String,
    val variationId: String = "",
    val favorite: Boolean = false,
    val practiceCount: Int = 0,
    val lastPracticedAt: Long? = null,
    val sectionMasteryJson: String = "{}",
    val streakDays: Int = 0,
    val nextReviewAt: Long? = null,
    val simplifyMode: Boolean = false,
    val adaptiveOverrideJson: String? = null,
    val targetTempo: Int? = null,
)

@Entity(tableName = "song_annotations")
data class SongAnnotationEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val profileId: String,
    val songId: String,
    val sectionId: String,
    val markerChord: String? = null,
    val markerMeasure: Int? = null,
    val body: String,
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = createdAt,
)

@Entity(tableName = "song_collaborator_comments")
data class SongCollaboratorCommentEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val profileId: String,
    val songId: String,
    val sectionId: String? = null,
    val body: String,
    val authorId: String,
    val role: String = "viewer",
    val createdAt: Long = System.currentTimeMillis(),
)

@Entity(tableName = "song_queue_history")
data class SongQueueHistoryEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val profileId: String,
    val queueId: String,
    val songIds: List<String>,
    val completedAt: Long = System.currentTimeMillis(),
    val lastSongId: String? = null,
)

@Entity(tableName = "weekly_practice_goals", primaryKeys = ["profileId", "weekStart"])
data class WeeklyPracticeGoalEntity(
    val profileId: String,
    val weekStart: String,
    val targetSessions: Int = 3,
    val completedSessions: Int = 0,
)

@Entity(tableName = "song_recordings")
data class SongRecordingEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val profileId: String,
    val songId: String,
    val sectionId: String? = null,
    val filePath: String,
    val durationMs: Long,
    val createdAt: Long = System.currentTimeMillis(),
    val archivedAt: Long? = null,
)

class StringListConverter {
    @TypeConverter fun encode(value: List<String>): String = Json.encodeToString(value)
    @TypeConverter fun decode(value: String): List<String> = Json.decodeFromString(value)
}

@Dao
interface ProfileDao {
    @Query("SELECT * FROM student_profiles ORDER BY createdAt") fun observeAll(): Flow<List<StudentProfileEntity>>
    @Query("SELECT * FROM student_profiles WHERE isSelected = 1 LIMIT 1") suspend fun selected(): StudentProfileEntity?
    @Query("SELECT * FROM student_profiles ORDER BY createdAt LIMIT 1") suspend fun first(): StudentProfileEntity?
    @Insert(onConflict = OnConflictStrategy.ABORT) suspend fun insert(profile: StudentProfileEntity)
    @Query("UPDATE student_profiles SET isSelected = 0, updatedAt = :now") suspend fun clearSelection(now: Long)
    @Query("UPDATE student_profiles SET isSelected = 1, updatedAt = :now WHERE id = :id") suspend fun select(id: String, now: Long)
}

@Dao
interface ProgressDao {
    @Query("SELECT * FROM chord_progress WHERE profileId = :profileId") fun observe(profileId: String): Flow<List<ChordProgressEntity>>
    @Query("SELECT * FROM chord_progress WHERE profileId = :profileId AND chordId = :chordId LIMIT 1")
    suspend fun get(profileId: String, chordId: String): ChordProgressEntity?
    @Upsert suspend fun upsert(progress: ChordProgressEntity)
}

@Dao
interface PackDao {
    @Query("SELECT * FROM custom_practice_packs ORDER BY createdAt") fun observeAll(): Flow<List<CustomPracticePackEntity>>
    @Insert(onConflict = OnConflictStrategy.ABORT) suspend fun insert(pack: CustomPracticePackEntity)
    @Query("DELETE FROM custom_practice_packs WHERE id = :id") suspend fun delete(id: String)
}

@Dao
interface SongLibraryDao {
    @Query("SELECT * FROM song_library_collections WHERE profileId = :profileId ORDER BY createdAt") fun observe(profileId: String): Flow<List<SongLibraryEntity>>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun upsert(collection: SongLibraryEntity)
    @Query("DELETE FROM song_library_collections WHERE id = :id") suspend fun delete(id: String)
}

@Dao
interface CustomSongDao {
    @Query("SELECT * FROM custom_song_records WHERE profileId = :profileId ORDER BY createdAt") fun observe(profileId: String): Flow<List<CustomSongEntity>>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun upsert(song: CustomSongEntity)
}

@Dao
interface ImportedSongDao {
    @Query("SELECT * FROM imported_song_records WHERE profileId = :profileId ORDER BY importedAt DESC") fun observe(profileId: String): Flow<List<ImportedSongEntity>>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insert(song: ImportedSongEntity)
}

@Dao
interface SongPracticeDao {
    @Query("SELECT * FROM song_practice_records WHERE profileId = :profileId") fun observe(profileId: String): Flow<List<SongPracticeEntity>>
    @Upsert suspend fun upsert(record: SongPracticeEntity)
}

@Dao
interface SongQueueHistoryDao {
    @Query("SELECT * FROM song_queue_history WHERE profileId = :profileId ORDER BY completedAt DESC") fun observe(profileId: String): Flow<List<SongQueueHistoryEntity>>
    @Insert suspend fun insert(history: SongQueueHistoryEntity)
}

@Dao
interface WeeklyGoalDao {
    @Query("SELECT * FROM weekly_practice_goals WHERE profileId = :profileId ORDER BY weekStart DESC LIMIT 1") fun observe(profileId: String): Flow<WeeklyPracticeGoalEntity?>
    @Upsert suspend fun upsert(goal: WeeklyPracticeGoalEntity)
}

@Dao
interface SongRecordingDao {
    @Query("SELECT * FROM song_recordings WHERE profileId = :profileId ORDER BY createdAt DESC") fun observe(profileId: String): Flow<List<SongRecordingEntity>>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insert(recording: SongRecordingEntity)
    @Query("DELETE FROM song_recordings WHERE id = :id") suspend fun delete(id: String)
}

@Dao
interface SongAnnotationDao {
    @Query("SELECT * FROM song_annotations WHERE profileId = :profileId ORDER BY updatedAt DESC") fun observe(profileId: String): Flow<List<SongAnnotationEntity>>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun upsert(annotation: SongAnnotationEntity)
}

@Dao
interface SongCommentDao {
    @Query("SELECT * FROM song_collaborator_comments WHERE profileId = :profileId ORDER BY createdAt DESC") fun observe(profileId: String): Flow<List<SongCollaboratorCommentEntity>>
    @Insert(onConflict = OnConflictStrategy.REPLACE) suspend fun insert(comment: SongCollaboratorCommentEntity)
}

@Database(
    entities = [StudentProfileEntity::class, ChordProgressEntity::class, CustomPracticePackEntity::class, SongLibraryEntity::class, CustomSongEntity::class, ImportedSongEntity::class, SongPracticeEntity::class, SongQueueHistoryEntity::class, WeeklyPracticeGoalEntity::class, SongRecordingEntity::class, SongAnnotationEntity::class, SongCollaboratorCommentEntity::class],
    version = 8,
    exportSchema = true,
)
@TypeConverters(StringListConverter::class)
abstract class ChordHeroDatabase : RoomDatabase() {
    abstract fun profiles(): ProfileDao
    abstract fun progress(): ProgressDao
    abstract fun packs(): PackDao
    abstract fun songLibraries(): SongLibraryDao
    abstract fun customSongs(): CustomSongDao
    abstract fun importedSongs(): ImportedSongDao
    abstract fun songPractice(): SongPracticeDao
    abstract fun songQueueHistory(): SongQueueHistoryDao
    abstract fun weeklyGoals(): WeeklyGoalDao
    abstract fun songRecordings(): SongRecordingDao
    abstract fun songAnnotations(): SongAnnotationDao
    abstract fun songComments(): SongCommentDao

    companion object {
        fun create(context: Context): ChordHeroDatabase =
            Room.databaseBuilder(context, ChordHeroDatabase::class.java, "chord-hero-v1.db")
                .addMigrations(object : androidx.room.migration.Migration(1, 2) {
                    override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                        db.execSQL("CREATE TABLE IF NOT EXISTS song_library_collections (id TEXT NOT NULL PRIMARY KEY, profileId TEXT NOT NULL, name TEXT NOT NULL, description TEXT NOT NULL, songIds TEXT NOT NULL, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL)")
                        db.execSQL("CREATE TABLE IF NOT EXISTS imported_song_records (id TEXT NOT NULL PRIMARY KEY, profileId TEXT NOT NULL, title TEXT NOT NULL, artist TEXT NOT NULL, sourceUrl TEXT NOT NULL, notes TEXT NOT NULL, importedAt INTEGER NOT NULL)")
                    }
                }, object : androidx.room.migration.Migration(2, 3) {
                    override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                        db.execSQL("CREATE TABLE IF NOT EXISTS song_practice_records (profileId TEXT NOT NULL, songId TEXT NOT NULL, variationId TEXT NOT NULL, favorite INTEGER NOT NULL, practiceCount INTEGER NOT NULL, lastPracticedAt INTEGER, PRIMARY KEY(profileId, songId))")
                    }
                }, object : androidx.room.migration.Migration(3, 4) {
                    override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN isQueue INTEGER NOT NULL DEFAULT 0")
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN resumeSongId TEXT")
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN resumeVariationId TEXT")
                        db.execSQL("ALTER TABLE song_practice_records ADD COLUMN sectionMasteryJson TEXT NOT NULL DEFAULT '{}'")
                        db.execSQL("ALTER TABLE song_practice_records ADD COLUMN streakDays INTEGER NOT NULL DEFAULT 0")
                        db.execSQL("CREATE TABLE IF NOT EXISTS song_queue_history (id TEXT NOT NULL PRIMARY KEY, profileId TEXT NOT NULL, queueId TEXT NOT NULL, songIds TEXT NOT NULL, completedAt INTEGER NOT NULL, lastSongId TEXT)")
                        db.execSQL("CREATE TABLE IF NOT EXISTS weekly_practice_goals (profileId TEXT NOT NULL, weekStart TEXT NOT NULL, targetSessions INTEGER NOT NULL, completedSessions INTEGER NOT NULL, PRIMARY KEY(profileId, weekStart))")
                        db.execSQL("CREATE TABLE IF NOT EXISTS song_recordings (id TEXT NOT NULL PRIMARY KEY, profileId TEXT NOT NULL, songId TEXT NOT NULL, sectionId TEXT, filePath TEXT NOT NULL, durationMs INTEGER NOT NULL, createdAt INTEGER NOT NULL)")
                    }
                }, object : androidx.room.migration.Migration(4, 5) {
                    override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN targetDurationMinutes INTEGER NOT NULL DEFAULT 30")
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN capoChangesJson TEXT NOT NULL DEFAULT '[]'")
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN tuningChangesJson TEXT NOT NULL DEFAULT '[]'")
                        db.execSQL("ALTER TABLE song_practice_records ADD COLUMN nextReviewAt INTEGER")
                        db.execSQL("ALTER TABLE song_practice_records ADD COLUMN simplifyMode INTEGER NOT NULL DEFAULT 0")
                        db.execSQL("CREATE TABLE IF NOT EXISTS song_annotations (id TEXT NOT NULL PRIMARY KEY, profileId TEXT NOT NULL, songId TEXT NOT NULL, sectionId TEXT NOT NULL, markerChord TEXT, markerMeasure INTEGER, body TEXT NOT NULL, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL)")
                        db.execSQL("CREATE TABLE IF NOT EXISTS song_collaborator_comments (id TEXT NOT NULL PRIMARY KEY, profileId TEXT NOT NULL, songId TEXT NOT NULL, sectionId TEXT, body TEXT NOT NULL, authorId TEXT NOT NULL, role TEXT NOT NULL, createdAt INTEGER NOT NULL)")
                    }
                }, object : androidx.room.migration.Migration(5, 6) {
                    override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN archivedAt INTEGER")
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN transitionBreakSeconds INTEGER NOT NULL DEFAULT 30")
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN localRole TEXT NOT NULL DEFAULT 'owner'")
                        db.execSQL("ALTER TABLE imported_song_records ADD COLUMN archivedAt INTEGER")
                        db.execSQL("ALTER TABLE song_practice_records ADD COLUMN adaptiveOverrideJson TEXT")
                        db.execSQL("ALTER TABLE song_practice_records ADD COLUMN targetTempo INTEGER")
                        db.execSQL("ALTER TABLE song_recordings ADD COLUMN archivedAt INTEGER")
                    }
                }, object : androidx.room.migration.Migration(6, 7) {
                    override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                        db.execSQL("ALTER TABLE song_library_collections ADD COLUMN setlistEntriesJson TEXT NOT NULL DEFAULT '[]'")
                        db.execSQL("CREATE TABLE IF NOT EXISTS custom_song_records (id TEXT NOT NULL PRIMARY KEY, profileId TEXT NOT NULL, songJson TEXT NOT NULL, createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL)")
                    }
                }, object : androidx.room.migration.Migration(7, 8) {
                    override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                        db.execSQL("ALTER TABLE imported_song_records ADD COLUMN rightsStatus TEXT NOT NULL DEFAULT 'unknown'")
                        db.execSQL("ALTER TABLE imported_song_records ADD COLUMN rightsEvidence TEXT NOT NULL DEFAULT ''")
                    }
                }).build()
    }
}

interface ProgressRepository {
    val profiles: Flow<List<StudentProfileEntity>>
    val packs: Flow<List<CustomPracticePackEntity>>
    suspend fun ensureSelectedProfile(): StudentProfileEntity
    suspend fun createProfile(name: String): StudentProfileEntity
    suspend fun selectProfile(id: String)
    fun progress(profileId: String): Flow<List<ChordProgressEntity>>
    suspend fun progress(profileId: String, chordId: String): ChordProgressEntity
    suspend fun save(progress: ChordProgressEntity)
    suspend fun addPack(pack: CustomPracticePackEntity)
    suspend fun addPacksAtomically(packs: List<CustomPracticePackEntity>)
    suspend fun deletePack(id: String)
    fun songLibraries(profileId: String): Flow<List<SongLibraryEntity>>
    fun importedSongs(profileId: String): Flow<List<ImportedSongEntity>>
    fun customSongs(profileId: String): Flow<List<CustomSongEntity>>
    suspend fun saveSongLibrary(collection: SongLibraryEntity)
    suspend fun saveSongLibraryAndSources(collection: SongLibraryEntity, sources: List<ImportedSongEntity>)
    suspend fun saveSongLibraryPack(collection: SongLibraryEntity, sources: List<ImportedSongEntity>, songs: List<CustomSongEntity>)
    suspend fun saveCustomSong(song: CustomSongEntity)
    suspend fun deleteSongLibrary(id: String)
    suspend fun saveImportedSong(song: ImportedSongEntity)
    fun songPractice(profileId: String): Flow<List<SongPracticeEntity>>
    suspend fun saveSongPractice(record: SongPracticeEntity)
    fun songQueueHistory(profileId: String): Flow<List<SongQueueHistoryEntity>>
    suspend fun addSongQueueHistory(history: SongQueueHistoryEntity)
    fun weeklyGoal(profileId: String): Flow<WeeklyPracticeGoalEntity?>
    suspend fun saveWeeklyGoal(goal: WeeklyPracticeGoalEntity)
    fun songRecordings(profileId: String): Flow<List<SongRecordingEntity>>
    suspend fun saveSongRecording(recording: SongRecordingEntity)
    suspend fun deleteSongRecording(id: String)
    fun songAnnotations(profileId: String): Flow<List<SongAnnotationEntity>>
    suspend fun saveSongAnnotation(annotation: SongAnnotationEntity)
    fun songComments(profileId: String): Flow<List<SongCollaboratorCommentEntity>>
    suspend fun saveSongComment(comment: SongCollaboratorCommentEntity)
}

class RoomProgressRepository(private val db: ChordHeroDatabase) : ProgressRepository {
    override val profiles = db.profiles().observeAll()
    override val packs = db.packs().observeAll()

    override suspend fun ensureSelectedProfile(): StudentProfileEntity {
        db.profiles().selected()?.let { return it }
        db.profiles().first()?.let { selectProfile(it.id); return it.copy(isSelected = true) }
        val seeded = StudentProfileEntity(name = "Current device profile", isSelected = true)
        db.profiles().insert(seeded)
        return seeded
    }

    override suspend fun createProfile(name: String): StudentProfileEntity {
        val profile = StudentProfileEntity(name = name.trim().ifBlank { "Student" })
        db.profiles().insert(profile)
        return profile
    }

    override suspend fun selectProfile(id: String) {
        db.withTransaction {
            val now = System.currentTimeMillis()
            db.profiles().clearSelection(now)
            db.profiles().select(id, now)
        }
    }

    override fun progress(profileId: String) = db.progress().observe(profileId)

    override suspend fun progress(profileId: String, chordId: String): ChordProgressEntity =
        db.progress().get(profileId, chordId) ?: ChordProgressEntity(profileId, chordId)

    override suspend fun save(progress: ChordProgressEntity) = db.progress().upsert(progress)

    override suspend fun addPack(pack: CustomPracticePackEntity) {
        db.packs().insert(pack.copy(chordIds = pack.chordIds.distinct().take(10)))
    }

    override suspend fun addPacksAtomically(packs: List<CustomPracticePackEntity>) {
        db.withTransaction {
            packs.forEach { db.packs().insert(it.copy(chordIds = it.chordIds.distinct().take(10))) }
        }
    }

    override suspend fun deletePack(id: String) = db.packs().delete(id)

    override fun songLibraries(profileId: String): Flow<List<SongLibraryEntity>> = db.songLibraries().observe(profileId)
    override fun importedSongs(profileId: String): Flow<List<ImportedSongEntity>> = db.importedSongs().observe(profileId)
    override fun customSongs(profileId: String): Flow<List<CustomSongEntity>> = db.customSongs().observe(profileId)
    override suspend fun saveSongLibrary(collection: SongLibraryEntity) = db.songLibraries().upsert(collection.copy(songIds = collection.songIds.distinct()))
    override suspend fun saveSongLibraryAndSources(collection: SongLibraryEntity, sources: List<ImportedSongEntity>) {
        db.withTransaction {
            db.songLibraries().upsert(collection.copy(songIds = collection.songIds.distinct()))
            sources.forEach { db.importedSongs().insert(it) }
        }
    }
    override suspend fun saveSongLibraryPack(collection: SongLibraryEntity, sources: List<ImportedSongEntity>, songs: List<CustomSongEntity>) {
        db.withTransaction {
            db.songLibraries().upsert(collection.copy(songIds = collection.songIds.distinct()))
            sources.forEach { db.importedSongs().insert(it) }
            songs.forEach { db.customSongs().upsert(it) }
        }
    }
    override suspend fun saveCustomSong(song: CustomSongEntity) = db.customSongs().upsert(song)
    override suspend fun deleteSongLibrary(id: String) = db.songLibraries().delete(id)
    override suspend fun saveImportedSong(song: ImportedSongEntity) = db.importedSongs().insert(song)
    override fun songPractice(profileId: String): Flow<List<SongPracticeEntity>> = db.songPractice().observe(profileId)
    override suspend fun saveSongPractice(record: SongPracticeEntity) = db.songPractice().upsert(record)
    override fun songQueueHistory(profileId: String) = db.songQueueHistory().observe(profileId)
    override suspend fun addSongQueueHistory(history: SongQueueHistoryEntity) = db.songQueueHistory().insert(history)
    override fun weeklyGoal(profileId: String) = db.weeklyGoals().observe(profileId)
    override suspend fun saveWeeklyGoal(goal: WeeklyPracticeGoalEntity) = db.weeklyGoals().upsert(goal)
    override fun songRecordings(profileId: String) = db.songRecordings().observe(profileId)
    override suspend fun saveSongRecording(recording: SongRecordingEntity) = db.songRecordings().insert(recording)
    override suspend fun deleteSongRecording(id: String) = db.songRecordings().delete(id)
    override fun songAnnotations(profileId: String): Flow<List<SongAnnotationEntity>> = db.songAnnotations().observe(profileId)
    override suspend fun saveSongAnnotation(annotation: SongAnnotationEntity) = db.songAnnotations().upsert(annotation)
    override fun songComments(profileId: String): Flow<List<SongCollaboratorCommentEntity>> = db.songComments().observe(profileId)
    override suspend fun saveSongComment(comment: SongCollaboratorCommentEntity) = db.songComments().insert(comment)
}
