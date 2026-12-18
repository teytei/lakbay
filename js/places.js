// Destination data for the trip form, so nothing has to be typed by hand.
// Country rows: ISO code | name | currency code | symbol | a well-photographed city used to find a cover photo.
(function () {
  const rows = `AE|United Arab Emirates|AED|AED |Dubai
AR|Argentina|ARS|AR$|Buenos Aires
AU|Australia|AUD|A$|Sydney
AT|Austria|EUR|€|Vienna
BH|Bahrain|BHD|BD |Manama
BE|Belgium|EUR|€|Brussels
BT|Bhutan|BTN|Nu |Thimphu
BR|Brazil|BRL|R$|Rio de Janeiro
BN|Brunei|BND|B$|Bandar Seri Begawan
KH|Cambodia|KHR|៛|Siem Reap
CA|Canada|CAD|C$|Vancouver
CN|China|CNY|¥|Beijing
HR|Croatia|EUR|€|Dubrovnik
CZ|Czechia|CZK|Kč |Prague
DK|Denmark|DKK|kr |Copenhagen
EG|Egypt|EGP|E£|Cairo
FI|Finland|EUR|€|Helsinki
FR|France|EUR|€|Paris
GE|Georgia|GEL|₾|Tbilisi
DE|Germany|EUR|€|Berlin
GR|Greece|EUR|€|Athens
GU|Guam|USD|$|Guam
HK|Hong Kong|HKD|HK$|Hong Kong
HU|Hungary|HUF|Ft |Budapest
IS|Iceland|ISK|kr |Reykjavik
IN|India|INR|₹|Delhi
ID|Indonesia|IDR|Rp |Bali
IE|Ireland|EUR|€|Dublin
IL|Israel|ILS|₪|Jerusalem
IT|Italy|EUR|€|Rome
JP|Japan|JPY|¥|Tokyo
JO|Jordan|JOD|JD |Amman
KE|Kenya|KES|KSh |Nairobi
KW|Kuwait|KWD|KD |Kuwait City
LA|Laos|LAK|₭|Luang Prabang
MO|Macau|MOP|MOP$|Macau
MY|Malaysia|MYR|RM |Kuala Lumpur
MV|Maldives|MVR|Rf |Malé
MX|Mexico|MXN|MX$|Mexico City
MN|Mongolia|MNT|₮|Ulaanbaatar
MA|Morocco|MAD|DH |Marrakech
MM|Myanmar|MMK|K |Yangon
NP|Nepal|NPR|Rs |Kathmandu
NL|Netherlands|EUR|€|Amsterdam
NZ|New Zealand|NZD|NZ$|Auckland
NO|Norway|NOK|kr |Oslo
OM|Oman|OMR|OMR |Muscat
PW|Palau|USD|$|Koror
PE|Peru|PEN|S/|Cusco
PL|Poland|PLN|zł |Kraków
PT|Portugal|EUR|€|Lisbon
QA|Qatar|QAR|QR |Doha
RU|Russia|RUB|₽|Moscow
SA|Saudi Arabia|SAR|SR |Riyadh
SG|Singapore|SGD|S$|Singapore
ZA|South Africa|ZAR|R |Cape Town
KR|South Korea|KRW|₩|Seoul
ES|Spain|EUR|€|Barcelona
LK|Sri Lanka|LKR|Rs |Colombo
SE|Sweden|SEK|kr |Stockholm
CH|Switzerland|CHF|CHF |Zurich
TW|Taiwan|TWD|NT$|Taipei
TH|Thailand|THB|฿|Bangkok
TR|Türkiye|TRY|₺|Istanbul
GB|United Kingdom|GBP|£|London
US|United States|USD|$|New York City
VN|Vietnam|VND|₫|Hanoi`;

  const flagOf = code => String.fromCodePoint.apply(null, code.split('').map(c => 0x1F1E6 + c.charCodeAt(0) - 65));

  // Places in the Philippines: name shown | page title to look up for a photo (when it differs).
  const ph = `Baguio
Baler|Baler, Aurora
Banaue
Batanes
Bohol
Boracay
Camiguin
Cebu|Cebu City
Coron|Coron, Palawan
Davao|Davao City
Dumaguete
El Nido|El Nido, Palawan
Iloilo|Iloilo City
La Union|San Juan, La Union
Legazpi|Legazpi, Albay
Manila
Pagudpud
Puerto Galera
Puerto Princesa
Sagada
Siargao
Siquijor
Subic|Subic Bay
Tagaytay
Vigan`;

  window.Geo = {
    flagOf,
    countries: rows.split('\n').map(r => { const p = r.split('|'); return { code: p[0], name: p[1], cur: p[2], sym: p[3], city: p[4], flag: flagOf(p[0]) }; }),
    phPlaces: ph.split('\n').map(r => { const p = r.split('|'); return { name: p[0], title: p[1] || p[0] }; }),
    country(code) { return this.countries.find(c => c.code === code) || null; },

    // Exchange rates: pesos per 1 unit of a currency. Fetched once per visit, with a second source as backup.
    _rates: null,
    async rate(cur) {
      if (cur === 'PHP') return { rate: 1, date: '' };
      if (!this._rates) {
        try {
          const d = await (await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/php.json')).json();
          this._rates = { date: d.date, per: c => d.php[c.toLowerCase()] };
        } catch (e) {
          const d = await (await fetch('https://open.er-api.com/v6/latest/PHP')).json();
          if (d.result !== 'success') throw new Error('no rates');
          this._rates = { date: (d.time_last_update_utc || '').slice(5, 16), per: c => d.rates[c] };
        }
      }
      const per = this._rates.per(cur);
      if (!per) throw new Error('no rate for ' + cur);
      const r = 1 / per;
      return { rate: +(r >= 1 ? r.toFixed(2) : r.toPrecision(3)), date: this._rates.date };
    },

    // Cover photo: the page's lead picture on Wikivoyage, then Wikipedia. Maps, flags and tall pictures are skipped.
    // Returns a link, '' when the pages have no usable photo, or null when neither site could be reached.
    async cover(title) {
      let answered = false;
      for (const site of ['en.wikivoyage.org', 'en.wikipedia.org']) {
        try {
          const r = await fetch('https://' + site + '/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail&pithumbsize=1200&titles=' + encodeURIComponent(title));
          if (!r.ok) continue;
          const d = await r.json(); answered = true;
          const p = Object.values(d.query.pages)[0], th = p && p.thumbnail;
          if (th && th.width >= th.height * 1.15 && !/map|flag|locator|coat_of|seal|logo|\.svg/i.test(th.source.split('?')[0])) return th.source;
        } catch (e) { /* try the next source */ }
      }
      return answered ? '' : null;
    }
  };
})();
