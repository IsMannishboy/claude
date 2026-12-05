import type { CollectionConfig } from 'payload'

import { adminOrOwner, anyone, hasRole, isAdminField, isAdminOrSeller } from '../access'

export const Media: CollectionConfig = {
  slug: 'media',
  access: {
    read: anyone,
    create: isAdminOrSeller,
    update: adminOrOwner('owner'),
    delete: adminOrOwner('owner'),
  },
  hooks: {
    // beforeValidate (not beforeChange) so the value exists before `required` is checked.
    beforeValidate: [
      ({ data, operation, req }) => {
        if (!data) return data
        if (operation === 'create' && req.user && !hasRole(req.user, 'admin')) {
          data.owner = req.user.id
        }
        return data
      },
    ],
  },
  upload: {
    mimeTypes: ['image/*'],
  },
  fields: [
    { name: 'alt', type: 'text', required: true },
    {
      name: 'owner',
      type: 'relationship',
      relationTo: 'users',
      required: true,
      access: { update: isAdminField },
      admin: { position: 'sidebar' },
    },
  ],
}
