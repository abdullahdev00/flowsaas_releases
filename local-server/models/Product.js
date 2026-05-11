const mongoose = require('mongoose');

const ProductSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  category: String,
  price: Number,
  isAvailable: { type: Boolean, default: true },
  inventoryConfig: {
    mode: { type: String, enum: ['none', 'stock', 'recipe', 'ready'], default: 'none' },
    currentStock: Number,
    minStock: Number,
    readyItemId: String,
    recipe: [{
      ingredientId: String,
      ingredientName: String,
      quantity: Number,
      unit: String
    }]
  },
  variants: [{
    id: String,
    name: String,
    price: Number,
    isAvailable: Boolean,
    inventoryConfig: {
      mode: { type: String, enum: ['none', 'stock', 'recipe', 'ready'], default: 'none' },
      currentStock: Number,
      minStock: Number,
      readyItemId: String,
      recipe: [{
        ingredientId: String,
        ingredientName: String,
        quantity: Number,
        unit: String
      }]
    }
  }],
  branchId: String,
  
  // Sync Management
  isSynced: { type: Boolean, default: false }
}, { 
  timestamps: true,
  strict: false 
});

module.exports = mongoose.model('Product', ProductSchema);
