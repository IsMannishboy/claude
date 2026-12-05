import { CollectionConfig } from 'payload/types';

export const Products: CollectionConfig = {
  slug: 'products',
  admin: { useAsTitle: 'title' },
  access: { read: () => true },
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'description', type: 'richText' },
    { name: 'price', type: 'number', required: true, min: 0 },
    { name: 'category', type: 'relationship', relationTo: 'categories' },
    { name: 'seller', type: 'relationship', relationTo: 'users', required: true },
    { name: 'image', type: 'upload', relationTo: 'media' },
  ],
};
