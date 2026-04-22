# Töritanuló Mobile

Expo / React Native mobil app a Renderen futó Töritanuló backendhez.

Ez nem a webes React kód egyszerű másolata: a webes funkciók mobilos újraépítése React Native komponensekkel. A design a webes Töritanuló világát követi: sötét hero panelek, világoskék háttér, üveges kártyák, hub csempék, stat panelek és mobil bottom navigation.

Backend:

```text
https://toritanulobackend-1.onrender.com
```

Expo Snack használat:

1. Nyisd meg: https://snack.expo.dev/
2. Az `App.js` tartalmát másold be Snackben az `App.js` fájlba.
3. Ha Snack kéri, a dependencies maradhatnak Expo alapértelmezettek.
4. Telefonon Expo Go appal olvasd be a QR kódot.

Lokális indítás:

```powershell
npm install
npm run web
```

Androidos kipróbálás Expo Go-val:

```powershell
npm start
```

Ezután olvasd be a QR kódot az Expo Go alkalmazással.

Ez az első teljes mobilos átírási alap:

- login
- főmenü
- tételek lista és tételolvasó
- kvíz témák, tesztek és kitöltés
- rövid, hosszú és komplex esszé szekciók
- profil
- admin belépési pont admin felhasználóknak
