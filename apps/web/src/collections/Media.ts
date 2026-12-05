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
      // Non-admins always own their uploads; admins own theirs unless they pick another owner.
      ({ data, operation, req }) => {
        if (!data) return data
        if (operation === 'create' && req.user) {
          if (!hasRole(req.user, 'admin') || !data.owner) data.owner = req.user.id
        }
        return data
      },
    ],
  },
  upload: {
    mimeTypes: ['image/*'],
    // In Docker this is a volume (/data/media); locally defaults to apps/web/media.
    staticDir: process.env.MEDIA_DIR || 'media',
    // Generated once on upload (sharp); the storefront never serves originals in lists.
    imageSizes: [
      { name: 'card', width: 600, height: 600, position: 'centre' },
      { name: 'large', width: 1200, withoutEnlargement: true },
    ],
    adminThumbnail: 'card',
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
