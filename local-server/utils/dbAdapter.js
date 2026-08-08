const path = require('path');
const { getSqliteDb } = require('./sqliteDb');

class MongooseQueryChain {
  constructor(promiseFn) {
    this.promiseFn = promiseFn;
    this._sort = null;
    this._limit = null;
    this._skip = null;
  }

  sort(sortOpt) {
    this._sort = sortOpt;
    return this;
  }

  limit(limitOpt) {
    this._limit = limitOpt;
    return this;
  }

  skip(skipOpt) {
    this._skip = skipOpt;
    return this;
  }

  select() {
    return this;
  }

  populate() {
    return this;
  }

  async execute() {
    return this.promiseFn(this._sort, this._limit, this._skip);
  }

  then(onFulfilled, onRejected) {
    return this.execute().then(onFulfilled, onRejected);
  }

  catch(onRejected) {
    return this.execute().catch(onRejected);
  }
}

function getTableName(modelName) {
  const map = {
    'DeletionLog': 'deletionlogs',
    'KitchenSection': 'kitchensections',
    'AnalyticsVault': 'analyticsvaults',
    'ClientConfig': 'clientconfigs',
    'SecurityConfig': 'securityconfigs',
    'LedgerSettlement': 'ledgersettlements',
    'DeliveryPartner': 'deliverypartners',
    'ReceiptSetting': 'receiptsettings',
    'RestaurantSetting': 'restaurantsettings',
    'StaffAttendance': 'staffattendances',
    'SupplierTransaction': 'suppliertransactions',
    'FinanceAccount': 'financeaccounts',
    'FinanceTransaction': 'financetransactions',
    'InventoryHistory': 'inventoryhistories',
    'Branch': 'branches'
  };

  if (map[modelName]) return map[modelName];

  let name = modelName.toLowerCase();
  if (name.endsWith('y')) {
    return name.slice(0, -1) + 'ies';
  }
  return name + 's';
}

function matchesQuery(data, query) {
  if (!query || Object.keys(query).length === 0) return true;

  for (const key of Object.keys(query)) {
    const val = query[key];

    if (key === '$or') {
      if (!Array.isArray(val)) continue;
      let matched = false;
      for (const subQuery of val) {
        if (matchesQuery(data, subQuery)) {
          matched = true;
          break;
        }
      }
      if (!matched) return false;
      continue;
    }

    if (key === '$and') {
      if (!Array.isArray(val)) continue;
      for (const subQuery of val) {
        if (!matchesQuery(data, subQuery)) return false;
      }
      continue;
    }

    let docVal = data[key];
    if (key === 'id' && data.id === undefined) {
      docVal = data._id;
    }

    if (val && typeof val === 'object' && !Array.isArray(val)) {
      for (const op of Object.keys(val)) {
        const opVal = val[op];
        if (op === '$gte') {
          // Parse as date if possible for date matching, otherwise direct compare
          const dVal = (typeof docVal === 'string' && !isNaN(Date.parse(docVal))) ? new Date(docVal) : docVal;
          const oVal = (typeof opVal === 'string' && !isNaN(Date.parse(opVal))) ? new Date(opVal) : opVal;
          if (!(dVal >= oVal)) return false;
        } else if (op === '$lte') {
          const dVal = (typeof docVal === 'string' && !isNaN(Date.parse(docVal))) ? new Date(docVal) : docVal;
          const oVal = (typeof opVal === 'string' && !isNaN(Date.parse(opVal))) ? new Date(opVal) : opVal;
          if (!(dVal <= oVal)) return false;
        } else if (op === '$gt') {
          const dVal = (typeof docVal === 'string' && !isNaN(Date.parse(docVal))) ? new Date(docVal) : docVal;
          const oVal = (typeof opVal === 'string' && !isNaN(Date.parse(opVal))) ? new Date(opVal) : opVal;
          if (!(dVal > oVal)) return false;
        } else if (op === '$lt') {
          const dVal = (typeof docVal === 'string' && !isNaN(Date.parse(docVal))) ? new Date(docVal) : docVal;
          const oVal = (typeof opVal === 'string' && !isNaN(Date.parse(opVal))) ? new Date(opVal) : opVal;
          if (!(dVal < oVal)) return false;
        } else if (op === '$in') {
          if (!Array.isArray(opVal) || !opVal.includes(docVal)) return false;
        } else if (op === '$nin') {
          if (Array.isArray(opVal) && opVal.includes(docVal)) return false;
        } else if (op === '$ne') {
          if (docVal === opVal) return false;
        }
      }
    } else {
      if (Array.isArray(docVal)) {
        if (!docVal.includes(val)) return false;
      } else if (docVal !== val) {
        return false;
      }
    }
  }

  return true;
}

function sortData(results, sortOpt) {
  if (!sortOpt) return results;
  const keys = Object.keys(sortOpt);
  if (keys.length === 0) return results;

  return results.sort((a, b) => {
    for (const key of keys) {
      const order = sortOpt[key]; // 1 for asc, -1 for desc
      let valA = a[key];
      let valB = b[key];

      if (valA === undefined) valA = '';
      if (valB === undefined) valB = '';

      if (valA < valB) return order === 1 ? -1 : 1;
      if (valA > valB) return order === 1 ? 1 : -1;
    }
    return 0;
  });
}

function wrapDoc(doc, modelName) {
  if (!doc) return null;
  
  Object.defineProperty(doc, 'toObject', {
    value: function() { return { ...this }; },
    writable: true,
    configurable: true,
    enumerable: false
  });
  
  Object.defineProperty(doc, 'save', {
    value: async function() {
      const sqliteDb = getSqliteDb();
      const tableName = getTableName(modelName);
      
      const payload = { ...this };
      delete payload._id;
      delete payload.isSynced;
      
      const updatedAtVal = new Date().toISOString();
      const syncStatusVal = this.isSynced ? 'synced' : 'pending';

      await sqliteDb.run(
        `INSERT OR REPLACE INTO ${tableName} (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)`,
        [this.id, JSON.stringify(payload), updatedAtVal, syncStatusVal]
      );
    },
    writable: true,
    configurable: true,
    enumerable: false
  });
  
  return doc;
}

async function findSqlite(tableName, query, sortOpt, limitOpt, skipOpt, modelName) {
  const sqliteDb = getSqliteDb();
  let rows = [];
  let singleId = query.id || query._id;
  
  if (typeof singleId === 'string') {
    const row = await sqliteDb.get(`SELECT * FROM ${tableName} WHERE id = ?`, [singleId]);
    if (row) rows = [row];
  } else {
    rows = await sqliteDb.all(`SELECT * FROM ${tableName}`);
  }

  let results = [];
  for (const row of rows) {
    try {
      const doc = JSON.parse(row.data);
      doc._id = row.id;
      doc.id = row.id;
      doc.updatedAt = row.updatedAt;
      doc.isSynced = row.syncStatus === 'synced';

      if (matchesQuery(doc, query)) {
        results.push(wrapDoc(doc, modelName));
      }
    } catch (e) {
      console.error(`Error parsing row data in table ${tableName}:`, e.message);
    }
  }

  results = sortData(results, sortOpt);

  if (typeof skipOpt === 'number') {
    results = results.slice(skipOpt);
  }

  if (typeof limitOpt === 'number') {
    results = results.slice(0, limitOpt);
  }

  return results;
}

async function findOneAndUpdateSqlite(tableName, query, updatePayload, options = {}, modelName) {
  const sqliteDb = getSqliteDb();
  let existing = null;
  let singleId = query.id || query._id;
  
  if (typeof singleId === 'string') {
    const row = await sqliteDb.get(`SELECT * FROM ${tableName} WHERE id = ?`, [singleId]);
    if (row) {
      existing = JSON.parse(row.data);
      existing._id = row.id;
      existing.id = row.id;
      existing.updatedAt = row.updatedAt;
      existing.isSynced = row.syncStatus === 'synced';
    }
  } else {
    const rows = await sqliteDb.all(`SELECT * FROM ${tableName}`);
    for (const row of rows) {
      const doc = JSON.parse(row.data);
      doc._id = row.id;
      doc.id = row.id;
      doc.updatedAt = row.updatedAt;
      doc.isSynced = row.syncStatus === 'synced';
      if (matchesQuery(doc, query)) {
        existing = doc;
        break;
      }
    }
  }

  let docData = existing ? { ...existing } : {};
  
  if (!existing) {
    if (!options.upsert) {
      return null;
    }
    
    // Seed new document with query fields
    for (const key of Object.keys(query)) {
      if (!key.startsWith('$') && query[key] !== undefined) {
        const val = query[key];
        if (val === null || typeof val !== 'object' || Array.isArray(val)) {
          docData[key] = val;
        } else {
          const subKeys = Object.keys(val);
          const hasOp = subKeys.some(sk => sk.startsWith('$'));
          if (!hasOp) {
            docData[key] = val;
          }
        }
      }
    }

    const queryId = query.id || query._id;
    const fallbackId = `id_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`;
    docData.id = updatePayload.id || updatePayload.$set?.id || queryId || fallbackId;
    docData._id = docData.id;
  }

  const applyUpdate = (target, payload) => {
    if (!payload) return;
    const keys = Object.keys(payload);
    const hasOperators = keys.some(k => k.startsWith('$'));
    
    if (!hasOperators) {
      Object.assign(target, payload);
      return;
    }
    
    if (payload.$set) {
      Object.assign(target, payload.$set);
    }
    if (payload.$inc) {
      for (const k of Object.keys(payload.$inc)) {
        target[k] = (target[k] || 0) + payload.$inc[k];
      }
    }
    if (payload.$setOnInsert && !existing) {
      Object.assign(target, payload.$setOnInsert);
    }
    if (payload.$max) {
      for (const k of Object.keys(payload.$max)) {
        target[k] = Math.max(target[k] || 0, payload.$max[k]);
      }
    }
  };

  applyUpdate(docData, updatePayload);

  const finalPayload = { ...docData };
  delete finalPayload._id;
  delete finalPayload.isSynced;
  
  const updatedAtVal = new Date().toISOString();
  const isSyncedVal = updatePayload.isSynced === true || updatePayload.$set?.isSynced === true;
  const syncStatusVal = isSyncedVal ? 'synced' : 'pending';

  await sqliteDb.run(
    `INSERT OR REPLACE INTO ${tableName} (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)`,
    [docData.id, JSON.stringify(finalPayload), updatedAtVal, syncStatusVal]
  );

  return wrapDoc(docData, modelName);
}

async function findOneAndDeleteSqlite(tableName, query, modelName) {
  const sqliteDb = getSqliteDb();
  const existing = await findSqlite(tableName, query, null, 1);
  if (existing.length === 0) return null;
  
  const targetId = existing[0].id;
  await sqliteDb.run(`DELETE FROM ${tableName} WHERE id = ?`, [targetId]);
  return wrapDoc(existing[0], modelName);
}

async function deleteManySqlite(tableName, query) {
  const sqliteDb = getSqliteDb();
  const existing = await findSqlite(tableName, query);
  let deletedCount = 0;
  for (const doc of existing) {
    await sqliteDb.run(`DELETE FROM ${tableName} WHERE id = ?`, [doc.id]);
    deletedCount++;
  }
  return { deletedCount };
}

async function updateManySqlite(tableName, query, updatePayload) {
  const sqliteDb = getSqliteDb();
  const existing = await findSqlite(tableName, query);
  let modifiedCount = 0;
  
  for (const doc of existing) {
    const keys = Object.keys(updatePayload);
    const hasOperators = keys.some(k => k.startsWith('$'));
    
    if (!hasOperators) {
      Object.assign(doc, updatePayload);
    } else {
      if (updatePayload.$set) Object.assign(doc, updatePayload.$set);
      if (updatePayload.$inc) {
        for (const k of Object.keys(updatePayload.$inc)) {
          doc[k] = (doc[k] || 0) + updatePayload.$inc[k];
        }
      }
    }

    const finalPayload = { ...doc };
    delete finalPayload._id;
    delete finalPayload.isSynced;

    const updatedAtVal = new Date().toISOString();
    const isSyncedVal = updatePayload.isSynced === true || updatePayload.$set?.isSynced === true;
    const syncStatusVal = isSyncedVal ? 'synced' : 'pending';

    await sqliteDb.run(
      `INSERT OR REPLACE INTO ${tableName} (id, data, updatedAt, syncStatus) VALUES (?, ?, ?, ?)`,
      [doc.id, JSON.stringify(finalPayload), updatedAtVal, syncStatusVal]
    );
    modifiedCount++;
  }
  
  return { modifiedCount };
}

async function bulkWriteSqlite(tableName, operations, modelName) {
  for (const op of operations) {
    if (op.updateOne) {
      const { filter, update, upsert } = op.updateOne;
      await findOneAndUpdateSqlite(tableName, filter, update, { upsert }, modelName);
    }
  }
  return { ok: true };
}

async function countDocumentsSqlite(tableName, query) {
  const sqliteDb = getSqliteDb();
  if (!query || Object.keys(query).length === 0) {
    const row = await sqliteDb.get(`SELECT COUNT(*) as count FROM ${tableName}`);
    return row ? row.count : 0;
  }
  const docs = await findSqlite(tableName, query);
  return docs.length;
}

const sqliteModels = {};

function getSqliteMockModel(modelName) {
  if (sqliteModels[modelName]) return sqliteModels[modelName];

  const tableName = getTableName(modelName);

  const MockModel = function(data) {
    Object.assign(this, data);
    return wrapDoc(this, modelName);
  };

  MockModel.find = (query) => new MongooseQueryChain((sort, limit, skip) => findSqlite(tableName, query || {}, sort, limit, skip, modelName));
  MockModel.findOne = (query) => new MongooseQueryChain(async (sort, limit, skip) => {
    const docs = await findSqlite(tableName, query || {}, sort, 1, skip, modelName);
    return docs.length > 0 ? wrapDoc(docs[0], modelName) : null;
  });
  MockModel.findOneAndUpdate = (query, update, options) => findOneAndUpdateSqlite(tableName, query, update, options, modelName);
  MockModel.findOneWithOptions = (query, options) => findOneAndUpdateSqlite(tableName, query, {}, options, modelName);
  MockModel.findOneAndDelete = (query) => findOneAndDeleteSqlite(tableName, query, modelName);
  MockModel.deleteMany = (query) => deleteManySqlite(tableName, query);
  MockModel.updateOne = (query, update, options) => findOneAndUpdateSqlite(tableName, query, update, options, modelName);
  MockModel.update = (query, update, options) => findOneAndUpdateSqlite(tableName, query, update, options, modelName);
  MockModel.updateMany = (query, update) => updateManySqlite(tableName, query, update);
  MockModel.bulkWrite = (operations) => bulkWriteSqlite(tableName, operations, modelName);
  MockModel.countDocuments = (query) => countDocumentsSqlite(tableName, query);
  MockModel.create = async function(payload) {
    if (Array.isArray(payload)) {
      const results = [];
      for (const item of payload) {
        const doc = new MockModel(item);
        await doc.save();
        results.push(doc);
      }
      return results;
    } else {
      const doc = new MockModel(payload);
      await doc.save();
      return doc;
    }
  };
  MockModel.insertMany = async function(payloads) {
    if (!Array.isArray(payloads)) payloads = [payloads];
    const results = [];
    for (const item of payloads) {
      const doc = new MockModel(item);
      await doc.save();
      results.push(doc);
    }
    return results;
  };
  MockModel.modelName = modelName;

  sqliteModels[modelName] = MockModel;
  return MockModel;
}

const modelsMap = {
  'Order': require('../models/Order'),
  'Counter': require('../models/Counter'),
  'Inventory': require('../models/Inventory'),
  'InventoryHistory': require('../models/InventoryHistory'),
  'Product': require('../models/Product'),
  'Category': require('../models/Category'),
  'Deal': require('../models/Deal'),
  'Table': require('../models/Table'),
  'DeletionLog': require('../models/DeletionLog'),
  'Expense': require('../models/Expense'),
  'Supplier': require('../models/Supplier'),
  'SupplierTransaction': require('../models/SupplierTransaction'),
  'Admin': require('../models/Admin'),
  'StaffAttendance': require('../models/StaffAttendance'),
  'FinanceAccount': require('../models/FinanceAccount'),
  'FinanceTransaction': require('../models/FinanceTransaction'),
  'Shift': require('../models/Shift'),
  'CashSettlement': require('../models/CashSettlement'),
  'WalletLog': require('../models/WalletLog'),
  'Customer': require('../models/Customer'),
  'DeliveryPartner': require('../models/DeliveryPartner'),
  'ReceiptSetting': require('../models/ReceiptSetting'),
  'Branch': require('../models/Branch'),
  'Coupon': require('../models/Coupon'),
  'KitchenSection': require('../models/KitchenSection'),
  'LedgerSettlement': require('../models/LedgerSettlement'),
  'ClientConfig': require('../models/ClientConfig'),
  'RestaurantSetting': require('../models/RestaurantSetting'),
  'SecurityConfig': require('../models/SecurityConfig'),
  'AnalyticsVault': require('../models/AnalyticsVault'),
  'Company': require('../models/Company')
};

const modelProxies = {};

function getModel(modelName) {
  if (modelProxies[modelName]) return modelProxies[modelName];

  const proxy = new Proxy(function MockConstructor(data) {
    const dbType = process.env.DATABASE_TYPE || 'mongodb';
    const targetModel = dbType === 'sqlite' ? getSqliteMockModel(modelName) : modelsMap[modelName];
    return new targetModel(data);
  }, {
    get(target, prop, receiver) {
      const dbType = process.env.DATABASE_TYPE || 'mongodb';
      const targetModel = dbType === 'sqlite' ? getSqliteMockModel(modelName) : modelsMap[modelName];
      const val = targetModel[prop];
      if (typeof val === 'function') {
        return val.bind(targetModel);
      }
      return val;
    },
    apply(target, thisArg, argumentsList) {
      const dbType = process.env.DATABASE_TYPE || 'mongodb';
      const targetModel = dbType === 'sqlite' ? getSqliteMockModel(modelName) : modelsMap[modelName];
      return Reflect.apply(targetModel, thisArg, argumentsList);
    },
    construct(target, argumentsList, newTarget) {
      const dbType = process.env.DATABASE_TYPE || 'mongodb';
      const targetModel = dbType === 'sqlite' ? getSqliteMockModel(modelName) : modelsMap[modelName];
      return Reflect.construct(targetModel, argumentsList, newTarget);
    }
  });

  modelProxies[modelName] = proxy;
  return proxy;
}

module.exports = {
  getModel,
  MongooseQueryChain
};
