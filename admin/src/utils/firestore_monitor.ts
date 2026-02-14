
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

        // Fancy Console Logging
        const color = type === 'write' ? '#ef4444' : (type === 'cache_hit' ? '#22c55e' : '#3b82f6');
        const icon = type === 'write' ? '✍️' : (type === 'cache_hit' ? '⚡' : '📖');

        console.groupCollapsed(
            `%c${icon} Firestore ${type.toUpperCase()} | ${page} | +${count} | Total: ${type === 'write' ? this.totalWrites : this.totalReads}`,
            `color: ${color}; font-weight: bold;`
        );
        console.log("Details:", entry);
        console.trace("Call Stack");
        console.groupEnd();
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
