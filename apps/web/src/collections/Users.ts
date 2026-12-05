import type { CollectionConfig } from 'payload'

import { adminOrOwner, hasRole, isAdmin, isAdminField } from '../access'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
    defaultColumns: ['email', 'name', 'role'],
  },
  auth: true,
  access: {
    // Only admins and sellers may enter /admin; buyers use the storefront.
    admin: ({ req }) => hasRole(req.user, 'admin', 'seller'),
    // Open registration: role cannot be set by non-admins (see field access), so it defaults to buyer.
    create: () => true,
    read: adminOrOwner('id'),
    update: adminOrOwner('id'),
    delete: isAdmin,
  },
  hooks: {
    beforeChange: [
      // The very first user (created via /admin "create first user") becomes admin.
      async ({ data, operation, req }) => {
        if (operation === 'create') {
          const { totalDocs } = await req.payload.count({ collection: 'users', req })
          if (totalDocs === 0) data.role = 'admin'
        }
        return data
      },
    ],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
    },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'buyer',
      options: [
        { label: 'Admin', value: 'admin' },
        { label: 'Seller', value: 'seller' },
        { label: 'Buyer', value: 'buyer' },
      ],
      saveToJWT: true,
      access: {
        create: isAdminField,
        update: isAdminField,
      },
      admin: { position: 'sidebar' },
    },
  ],
}
