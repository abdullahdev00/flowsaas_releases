
type InteractionType = 'read' | 'write' | 'listener_init' | 'cache_hit';

interface LogEntry {
    page: string;
    type: InteractionType;
    count: number;
    collection: string;
    timestamp: number;
}

class FirestoreMonitor {
    private logs: LogEntry[] = [];
    private totalReads = 0;
    private totalWrites = 0;

    log(page: string, type: InteractionType, count: number, collection: string) {
        if (type === 'read' || type === 'listener_init') this.totalReads += count;
        if (type === 'write') this.totalWrites += count;

        const entry = { page, type, count, collection, timestamp: Date.now() };
        this.logs.push(entry);
    }

    getStats() {
        return {
            reads: this.totalReads,
            writes: this.totalWrites,
            logs: this.logs
        };
    }

    reset() {
        this.totalReads = 0;
        this.totalWrites = 0;
        this.logs = [];
    }
}

export const monitor = new FirestoreMonitor();
