import { describe,it,expect } from 'vitest';
import {randomToken,digest,equal,encrypt,decrypt} from '../src/crypto.js';
const key='1'.repeat(64);
describe('Cryptographie',()=>{
 it('génère 256 bits sans réutilisation',()=>{expect(randomToken()).toMatch(/^[\w-]{43}$/);expect(randomToken()).not.toBe(randomToken());});
 it('HMAC stable et séparé par clé',()=>{expect(digest('ref',key)).toHaveLength(64);expect(digest('ref',key)).not.toBe(digest('ref','2'.repeat(64)));});
 it('comparaison sûre même pour longueurs différentes',()=>{expect(equal('a','a')).toBe(true);expect(equal('a','aa')).toBe(false);expect(equal('a','b')).toBe(false);});
 it('chiffrement AES-GCM réversible',()=>expect(decrypt(encrypt('secret',key),key)).toBe('secret'));
 it('IV aléatoire',()=>expect(encrypt('secret',key)).not.toBe(encrypt('secret',key)));
 it('refuse une mauvaise clé',()=>expect(()=>decrypt(encrypt('secret',key),'2'.repeat(64))).toThrow());
 it('refuse un contenu modifié',()=>{const x=encrypt('secret',key).split('.');x[2]='AAAA';expect(()=>decrypt(x.join('.'),key)).toThrow();});
});
