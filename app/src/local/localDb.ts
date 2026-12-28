import type { LocalImage } from './LocalImage.js';
import type { LocalProject } from './LocalProject.js';

const DB_NAME = 'poster-walls-local';
const DB_VERSION = 1;
const PROJECTS = 'projects';
const IMAGES = 'images';

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(PROJECTS, { keyPath: 'id' });
      request.result.createObjectStore(IMAGES, { keyPath: 'key' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

function settle<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function store(name: string, mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return (await open()).transaction(name, mode).objectStore(name);
}

export const projectsDb = {
  all: async () => settle((await store(PROJECTS, 'readonly')).getAll() as IDBRequest<LocalProject[]>),
  get: async (id: string) => settle((await store(PROJECTS, 'readonly')).get(id) as IDBRequest<LocalProject | undefined>),
  put: async (project: LocalProject) => {
    await settle((await store(PROJECTS, 'readwrite')).put(project));
  },
  delete: async (id: string) => {
    await settle((await store(PROJECTS, 'readwrite')).delete(id));
  },
};

export const imagesDb = {
  all: async () => settle((await store(IMAGES, 'readonly')).getAll() as IDBRequest<LocalImage[]>),
  keys: async () => settle((await store(IMAGES, 'readonly')).getAllKeys() as IDBRequest<string[]>),
  get: async (key: string) => settle((await store(IMAGES, 'readonly')).get(key) as IDBRequest<LocalImage | undefined>),
  put: async (image: LocalImage) => {
    await settle((await store(IMAGES, 'readwrite')).put(image));
  },
  delete: async (key: string) => {
    await settle((await store(IMAGES, 'readwrite')).delete(key));
  },
};
