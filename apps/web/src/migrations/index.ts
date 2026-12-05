import * as migration_20261205_173920_initial from './20261205_173920_initial';
import * as migration_20261205_184314_media_image_sizes from './20261205_184314_media_image_sizes';

export const migrations = [
  {
    up: migration_20261205_173920_initial.up,
    down: migration_20261205_173920_initial.down,
    name: '20261205_173920_initial',
  },
  {
    up: migration_20261205_184314_media_image_sizes.up,
    down: migration_20261205_184314_media_image_sizes.down,
    name: '20261205_184314_media_image_sizes'
  },
];
