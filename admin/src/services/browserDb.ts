import PouchDB from 'pouchdb';
import find from 'pouchdb-find';

PouchDB.plugin(find);
import { useNotificationStore } from '../store/useNotificationStore';

// Create a local database in the browser's IndexedDB/WebSQL
const browserOrdersDb = new PouchDB('browser_fallback_orders');

export const BrowserDataService = {
  async saveOrder(order: any) {
    try {
      const doc = {
        ...order,
        _id: order.id || `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        syncedToLocalServer: false,
        syncedToCloud: false,
        storedAt: new Date().toISOString(),
      };
      const result = await browserOrdersDb.put(doc);
      return result;
    } catch (err) {
      useNotificationStore.getState().addNotification({
        title: 'Browser Storage Error',
        message: 'Failed to save order to local browser storage.',
        type: 'error',
        persistent: true
      });
      throw err;
    }
  },

  async getUnsyncedOrders() {
    try {
      // Find orders that haven't been synced to either the local server or cloud
      const result = await browserOrdersDb.find({
        selector: {
          syncedToLocalServer: false,
          syncedToCloud: false
        }
      });
      return result.docs;
    } catch (err) {
      useNotificationStore.getState().addNotification({
        title: 'Browser Storage Error',
        message: 'Failed to retrieve unsynced orders from local browser storage.',
        type: 'error',
        persistent: false
      });
      return [];
    }
  },

  async markAsSyncedToLocal(id: string, rev: string) {
    try {
      await browserOrdersDb.put({
        ...(await browserOrdersDb.get(id)),
        _id: id,
        _rev: rev,
        syncedToLocalServer: true,
      });
    } catch (err) {
      useNotificationStore.getState().addNotification({
        title: 'Browser Storage Error',
        message: 'Failed to update sync status in browser storage.',
        type: 'error',
        persistent: false
      });
    }
  },
  
  async deleteOrder(id: string, rev: string) {
      try {
          await browserOrdersDb.remove(id, rev);
      } catch (err) {
          useNotificationStore.getState().addNotification({
              title: 'Browser Storage Error',
              message: 'Failed to delete order from browser storage.',
              type: 'error',
              persistent: false
          });
      }
  }
};
