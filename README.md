# Povratne letalske karte – spletna stran

Pregled najcenejših povratnih Ryanairovih letov z letališč v okolici Slovenije: **https://jostp.github.io/letalske-karte/**

*Shows the cheapest Ryanair return fares from airports around Slovenia and how their prices change over time.
The site is in Slovenian.*

## Kako deluje

Stran je navaden HTML, CSS in JavaScript brez knjižnic in strežnika. Cene prebere iz `podatki.json`, filtri,
razvrščanje in grafi pa se izračunajo v brskalniku. Podatke trikrat na dan pripravi
[iskalnik](https://github.com/JostP/letalske-karte-program), ki je objavljen posebej.

Ogled na svojem računalniku (dvojni klik na `index.html` ne deluje, ker brskalnik tako ne sme brati podatkov):

    python3 -m http.server 8000

## Predlogi in popravki

Napake in predloge oddaj med [Issues](https://github.com/JostP/letalske-karte/issues). Dobrodošli so tudi
»pull requesti«; spremembe vnesem ročno, ker samodejna objava cen prepiše vsebino repozitorija, zato jih morda
zaprem brez združitve, čeprav so upoštevane.

## Licenca

Koda je objavljena pod licenco [MIT](LICENSE). Licenca ne velja za cene letov v `podatki.json`.

Projekt ni povezan z Ryanairom in je namenjen osebni, nekomercialni rabi. Cene so informativne, velja tista, ki jo
vidiš pri Ryanairu.
