import type { Access, CollectionConfig, Where } from 'payload'

import { adminOrOwner, hasRole, isAdminField, isAdminOrSeller } from '../access'
import { stockEndpoints } from '../endpoints/stock'

// Guests and buyers see only active products; sellers also see their own drafts; admins see all.
const readProducts: Access = ({ req }) => {
  const { user } = req
  const activeOnly: Where = { active: { equals: true } }
  if (hasRole(user, 'admin')) return true
  if (user && hasRole(user, 'seller')) {
    return { or: [activeOnly, { seller: { equals: user.id } }] }
  }
  return activeOnly
}

export const Products: CollectionConfig = {
  slug: 'products',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'price', 'stock', 'category', 'seller', 'active'],
  },
  // Internal: POST /api/products/stock/reserve|release, used by apps/api at checkout.
  endpoints: stockEndpoints,
  access: {
    read: readProducts,
    create: isAdminOrSeller,
    update: adminOrOwner('seller'),
    delete: adminOrOwner('seller'),
  },
  hooks: {
    // beforeValidate (not beforeChange) so the value exists before `required` is checked.
    beforeValidate: [
      // Sellers always own what they create; admins default to themselves unless they pick a seller.
      ({ data, operation, req }) => {
        if (!data) return data
        if (operation === 'create' && req.user) {
          if (!hasRole(req.user, 'admin') || !data.seller) data.seller = req.user.id
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'Used in URLs, e.g. "iphone-15-black"' },
    },
    { name: 'description', type: 'richText' },
    {
      name: 'price',
      type: 'number',
      required: true,
      min: 0,
      admin: {
        description: 'In minor currency units (kopecks): 199900 = 1999.00',
        step: 1,
      },
      validate: (value: number | null | undefined) =>
        value == null || Number.isInteger(value) || 'Price must be a whole number of kopecks',
    },
    {
      name: 'stock',
      type: 'number',
      required: true,
      min: 0,
      defaultValue: 0,
      validate: (value: number | null | undefined) =>
        value == null || Number.isInteger(value) || 'Stock must be a whole number',
    },
    { name: 'category', type: 'relationship', relationTo: 'categories', index: true },
    { name: 'images', type: 'upload', relationTo: 'media', hasMany: true },
    {
      name: 'active',
      type: 'checkbox',
      defaultValue: true,
      index: true,
      admin: { position: 'sidebar', description: 'Visible in the storefront' },
    },
    {
      name: 'seller',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      index: true,
      // Filled automatically for sellers; editable by admins only.
      access: { update: isAdminField },
      admin: { position: 'sidebar' },
    },
  ],
}
