// Small offline vocabulary for high-confidence contrasts. Each key describes
// one sense. Bars separate complete forms, including multiword expressions.
// Missing entries are intentional. Never use a nearby spelling as evidence.
(() => {
  'use strict';

  const nouns = {
    en: {
      pear: 'pear|pears', apple: 'apple|apples', strawberry: 'strawberry|strawberries', banana: 'banana|bananas',
      lemon: 'lemon|lemons', orange: 'orange|oranges', tomato: 'tomato|tomatoes', potato: 'potato|potatoes',
      cucumber: 'cucumber|cucumbers', carrot: 'carrot|carrots', onion: 'onion|onions', egg: 'egg|eggs',
      dog: 'dog|dogs', cat: 'cat|cats', horse: 'horse|horses', book: 'book|books',
      key: 'key|keys', table: 'table|tables', chair: 'chair|chairs', window: 'window|windows',
      glass: 'glass|glasses', bottle: 'bottle|bottles', fork: 'fork|forks', spoon: 'spoon|spoons',
      sweater: 'sweater|sweaters|jumper|jumpers|pullover|pullovers',
      tshirt: 't shirt|t shirts|tshirt|tshirts', dress: 'dress|dresses',
      school: 'school|schools', library: 'library|libraries', restaurant: 'restaurant|restaurants'
    },
    it: {
      pear: 'pera|pere', apple: 'mela|mele', strawberry: 'fragola|fragole', banana: 'banana|banane',
      lemon: 'limone|limoni', orange: 'arancia|arance', tomato: 'pomodoro|pomodori', potato: 'patata|patate',
      cucumber: 'cetriolo|cetrioli', carrot: 'carota|carote', onion: 'cipolla|cipolle', egg: 'uovo|uova',
      dog: 'cane|cani', cat: 'gatto|gatti|gatta|gatte', horse: 'cavallo|cavalli', book: 'libro|libri',
      key: 'chiave|chiavi', table: 'tavolo|tavoli', chair: 'sedia|sedie', window: 'finestra|finestre',
      glass: 'bicchiere|bicchieri', bottle: 'bottiglia|bottiglie', fork: 'forchetta|forchette', spoon: 'cucchiaio|cucchiai',
      sweater: 'maglione|maglioni', tshirt: 'maglietta|magliette', dress: 'vestito|vestiti',
      school: 'scuola|scuole', library: 'biblioteca|biblioteche', restaurant: 'ristorante|ristoranti'
    },
    es: {
      pear: 'pera|peras', apple: 'manzana|manzanas', strawberry: 'fresa|fresas|frutilla|frutillas', banana: 'plátano|plátanos|banana|bananas|banano|bananos',
      lemon: 'limón|limones', orange: 'naranja|naranjas', tomato: 'tomate|tomates|jitomate|jitomates', potato: 'patata|patatas|papa|papas',
      cucumber: 'pepino|pepinos', carrot: 'zanahoria|zanahorias', onion: 'cebolla|cebollas', egg: 'huevo|huevos',
      dog: 'perro|perros|perra|perras', cat: 'gato|gatos|gata|gatas', horse: 'caballo|caballos', book: 'libro|libros',
      key: 'llave|llaves', table: 'mesa|mesas', chair: 'silla|sillas', window: 'ventana|ventanas',
      glass: 'vaso|vasos', bottle: 'botella|botellas', fork: 'tenedor|tenedores', spoon: 'cuchara|cucharas',
      sweater: 'suéter|suéteres', tshirt: 'camiseta|camisetas', dress: 'vestido|vestidos',
      school: 'escuela|escuelas|colegio|colegios', library: 'biblioteca|bibliotecas', restaurant: 'restaurante|restaurantes'
    },
    fr: {
      pear: 'poire|poires', apple: 'pomme|pommes', strawberry: 'fraise|fraises', banana: 'banane|bananes',
      lemon: 'citron|citrons', orange: 'orange|oranges', tomato: 'tomate|tomates', potato: 'pomme de terre|pommes de terre',
      cucumber: 'concombre|concombres', carrot: 'carotte|carottes', onion: 'oignon|oignons|ognon|ognons', egg: 'œuf|œufs|oeuf|oeufs',
      dog: 'chien|chiens|chienne|chiennes', cat: 'chat|chats', horse: 'cheval|chevaux', book: 'livre|livres',
      key: 'clé|clés|clef|clefs', table: 'table|tables', chair: 'chaise|chaises', window: 'fenêtre|fenêtres',
      glass: 'verre|verres', bottle: 'bouteille|bouteilles', fork: 'fourchette|fourchettes', spoon: 'cuillère|cuillères|cuiller|cuillers',
      sweater: 'pull|pulls', tshirt: 't shirt|t shirts|tee shirt|tee shirts', dress: 'robe|robes',
      school: 'école|écoles', library: 'bibliothèque|bibliothèques', restaurant: 'restaurant|restaurants'
    },
    pt: {
      pear: 'pera|peras', apple: 'maçã|maçãs', strawberry: 'morango|morangos', banana: 'banana|bananas',
      lemon: 'limão|limões', orange: 'laranja|laranjas', tomato: 'tomate|tomates', potato: 'batata|batatas',
      cucumber: 'pepino|pepinos', carrot: 'cenoura|cenouras', onion: 'cebola|cebolas', egg: 'ovo|ovos',
      dog: 'cão|cães|cachorro|cachorros', cat: 'gato|gatos|gata|gatas', horse: 'cavalo|cavalos', book: 'livro|livros',
      key: 'chave|chaves', table: 'mesa|mesas', chair: 'cadeira|cadeiras', window: 'janela|janelas',
      glass: 'copo|copos', bottle: 'garrafa|garrafas', fork: 'garfo|garfos', spoon: 'colher|colheres',
      sweater: 'suéter|suéteres', tshirt: 'camiseta|camisetas', dress: 'vestido|vestidos',
      school: 'escola|escolas', library: 'biblioteca|bibliotecas', restaurant: 'restaurante|restaurantes'
    },
    de: {
      pear: 'birne|birnen', apple: 'apfel|äpfel', strawberry: 'erdbeere|erdbeeren', banana: 'banane|bananen',
      lemon: 'zitrone|zitronen', orange: 'orange|orangen|apfelsine|apfelsinen', tomato: 'tomate|tomaten', potato: 'kartoffel|kartoffeln',
      cucumber: 'gurke|gurken', carrot: 'karotte|karotten|möhre|möhren', onion: 'zwiebel|zwiebeln', egg: 'ei|eier',
      dog: 'hund|hunde', cat: 'katze|katzen', horse: 'pferd|pferde', book: 'buch|bücher',
      key: 'schlüssel', table: 'tisch|tische', chair: 'stuhl|stühle', window: 'fenster',
      glass: 'glas|gläser', bottle: 'flasche|flaschen', fork: 'gabel|gabeln', spoon: 'löffel',
      sweater: 'pullover|pulli|pullis', tshirt: 't shirt|t shirts', dress: 'kleid|kleider',
      school: 'schule|schulen', library: 'bibliothek|bibliotheken|bücherei|büchereien', restaurant: 'restaurant|restaurants'
    },
    nl: {
      pear: 'peer|peren', apple: 'appel|appels|appelen', strawberry: 'aardbei|aardbeien', banana: 'banaan|bananen',
      lemon: 'citroen|citroenen', orange: 'sinaasappel|sinaasappels|sinaasappelen', tomato: 'tomaat|tomaten', potato: 'aardappel|aardappels|aardappelen',
      cucumber: 'komkommer|komkommers', carrot: 'wortel|wortels', onion: 'ui|uien', egg: 'ei|eieren',
      dog: 'hond|honden', cat: 'kat|katten|poes|poezen', horse: 'paard|paarden', book: 'boek|boeken',
      key: 'sleutel|sleutels', table: 'tafel|tafels', chair: 'stoel|stoelen', window: 'raam|ramen',
      glass: 'glas|glazen', bottle: 'fles|flessen', fork: 'vork|vorken', spoon: 'lepel|lepels',
      sweater: 'trui|truien', tshirt: 't shirt|t shirts', dress: 'jurk|jurken',
      school: 'school|scholen', library: 'bibliotheek|bibliotheken', restaurant: 'restaurant|restaurants'
    },
    sv: {
      pear: 'päron', apple: 'äpple|äpplen', strawberry: 'jordgubbe|jordgubbar', banana: 'banan|bananer',
      lemon: 'citron|citroner', orange: 'apelsin|apelsiner', tomato: 'tomat|tomater', potato: 'potatis|potatisar',
      cucumber: 'gurka|gurkor', carrot: 'morot|morötter', onion: 'lök|lökar', egg: 'ägg',
      dog: 'hund|hundar', cat: 'katt|katter', horse: 'häst|hästar', book: 'bok|böcker',
      key: 'nyckel|nycklar', table: 'bord', chair: 'stol|stolar', window: 'fönster',
      glass: 'glas', bottle: 'flaska|flaskor', fork: 'gaffel|gafflar', spoon: 'sked|skedar',
      sweater: 'stickad tröja|stickade tröjor', tshirt: 't shirt|t shirts', dress: 'klänning|klänningar',
      school: 'skola|skolor', library: 'bibliotek', restaurant: 'restaurang|restauranger'
    },
    no: {
      pear: 'pære|pærer', apple: 'eple|epler', strawberry: 'jordbær', banana: 'banan|bananer',
      lemon: 'sitron|sitroner', orange: 'appelsin|appelsiner', tomato: 'tomat|tomater', potato: 'potet|poteter',
      cucumber: 'agurk|agurker', carrot: 'gulrot|gulrøtter', onion: 'løk|løker', egg: 'egg',
      dog: 'hund|hunder', cat: 'katt|katter', horse: 'hest|hester', book: 'bok|bøker',
      key: 'nøkkel|nøkler', table: 'bord', chair: 'stol|stoler', window: 'vindu|vinduer',
      glass: 'glass', bottle: 'flaske|flasker', fork: 'gaffel|gafler', spoon: 'skje|skjeer',
      sweater: 'genser|gensere', tshirt: 't skjorte|t skjorter', dress: 'kjole|kjoler',
      school: 'skole|skoler', library: 'bibliotek', restaurant: 'restaurant|restauranter'
    },
    da: {
      pear: 'pære|pærer', apple: 'æble|æbler', strawberry: 'jordbær', banana: 'banan|bananer',
      lemon: 'citron|citroner', orange: 'appelsin|appelsiner', tomato: 'tomat|tomater', potato: 'kartoffel|kartofler',
      cucumber: 'agurk|agurker', carrot: 'gulerod|gulerødder', onion: 'løg', egg: 'æg',
      dog: 'hund|hunde', cat: 'kat|katte', horse: 'hest|heste', book: 'bog|bøger',
      key: 'nøgle|nøgler', table: 'bord|borde', chair: 'stol|stole', window: 'vindue|vinduer',
      glass: 'glas', bottle: 'flaske|flasker', fork: 'gaffel|gafler', spoon: 'ske|skeer',
      sweater: 'sweater|sweatere', tshirt: 't shirt|t shirts', dress: 'kjole|kjoler',
      school: 'skole|skoler', library: 'bibliotek|biblioteker', restaurant: 'restaurant|restauranter'
    },
    fi: {
      pear: 'päärynä|päärynät', apple: 'omena|omenat', strawberry: 'mansikka|mansikat', banana: 'banaani|banaanit',
      lemon: 'sitruuna|sitruunat', orange: 'appelsiini|appelsiinit', tomato: 'tomaatti|tomaatit', potato: 'peruna|perunat',
      cucumber: 'kurkku|kurkut', carrot: 'porkkana|porkkanat', onion: 'sipuli|sipulit', egg: 'muna|munat|kananmuna|kananmunat',
      dog: 'koira|koirat', cat: 'kissa|kissat', horse: 'hevonen|hevoset', book: 'kirja|kirjat',
      key: 'avain|avaimet', table: 'pöytä|pöydät', chair: 'tuoli|tuolit', window: 'ikkuna|ikkunat',
      glass: 'lasi|lasit', bottle: 'pullo|pullot', fork: 'haarukka|haarukat', spoon: 'lusikka|lusikat',
      sweater: 'villapaita|villapaidat', tshirt: 't paita|t paidat', dress: 'mekko|mekot',
      school: 'koulu|koulut', library: 'kirjasto|kirjastot', restaurant: 'ravintola|ravintolat'
    },
    pl: {
      pear: 'gruszka|gruszki', apple: 'jabłko|jabłka', strawberry: 'truskawka|truskawki', banana: 'banan|banany',
      lemon: 'cytryna|cytryny', orange: 'pomarańcza|pomarańcze', tomato: 'pomidor|pomidory', potato: 'ziemniak|ziemniaki',
      cucumber: 'ogórek|ogórki', carrot: 'marchewka|marchewki|marchew', onion: 'cebula|cebule', egg: 'jajko|jajka',
      dog: 'pies|psy', cat: 'kot|koty', horse: 'koń|konie', book: 'książka|książki',
      key: 'klucz|klucze', table: 'stół|stoły', chair: 'krzesło|krzesła', window: 'okno|okna',
      glass: 'szklanka|szklanki', bottle: 'butelka|butelki', fork: 'widelec|widelce', spoon: 'łyżka|łyżki',
      sweater: 'sweter|swetry', tshirt: 't shirt|t shirty', dress: 'sukienka|sukienki',
      school: 'szkoła|szkoły', library: 'biblioteka|biblioteki', restaurant: 'restauracja|restauracje'
    },
    ru: {
      pear: 'груша|груши', apple: 'яблоко|яблоки', strawberry: 'клубника', banana: 'банан|бананы',
      lemon: 'лимон|лимоны', orange: 'апельсин|апельсины', tomato: 'помидор|помидоры|томат|томаты', potato: 'картофель|картошка|картофелина|картофелины',
      cucumber: 'огурец|огурцы', carrot: 'морковь|морковка|морковки', onion: 'лук|луковица|луковицы', egg: 'яйцо|яйца',
      dog: 'собака|собаки|пёс|пес|псы', cat: 'кот|коты|кошка|кошки', horse: 'лошадь|лошади|конь|кони', book: 'книга|книги',
      key: 'ключ|ключи', table: 'стол|столы', chair: 'стул|стулья', window: 'окно|окна',
      glass: 'стакан|стаканы', bottle: 'бутылка|бутылки', fork: 'вилка|вилки', spoon: 'ложка|ложки',
      sweater: 'свитер|свитеры', tshirt: 'футболка|футболки', dress: 'платье|платья',
      school: 'школа|школы', library: 'библиотека|библиотеки', restaurant: 'ресторан|рестораны'
    },
    uk: {
      pear: 'груша|груші', apple: 'яблуко|яблука', strawberry: 'полуниця|полуниці', banana: 'банан|банани',
      lemon: 'лимон|лимони', orange: 'апельсин|апельсини', tomato: 'помідор|помідори|томат|томати', potato: 'картопля|картоплина|картоплини',
      cucumber: 'огірок|огірки', carrot: 'морква|морквина|морквини', onion: 'цибуля|цибулина|цибулини', egg: 'яйце|яйця',
      dog: 'собака|собаки|пес|пси', cat: 'кіт|коти|кішка|кішки', horse: 'кінь|коні', book: 'книга|книги|книжка|книжки',
      key: 'ключ|ключі', table: 'стіл|столи', chair: 'стілець|стільці', window: 'вікно|вікна',
      glass: 'склянка|склянки', bottle: 'пляшка|пляшки', fork: 'виделка|виделки', spoon: 'ложка|ложки',
      sweater: 'светр|светри', tshirt: 'футболка|футболки', dress: 'сукня|сукні',
      school: 'школа|школи', library: 'бібліотека|бібліотеки', restaurant: 'ресторан|ресторани'
    },
    el: {
      pear: 'αχλάδι|αχλάδια', apple: 'μήλο|μήλα', strawberry: 'φράουλα|φράουλες', banana: 'μπανάνα|μπανάνες',
      lemon: 'λεμόνι|λεμόνια', orange: 'πορτοκάλι|πορτοκάλια', tomato: 'ντομάτα|ντομάτες|τομάτα|τομάτες', potato: 'πατάτα|πατάτες',
      cucumber: 'αγγούρι|αγγούρια', carrot: 'καρότο|καρότα', onion: 'κρεμμύδι|κρεμμύδια', egg: 'αυγό|αυγά|αβγό|αβγά',
      dog: 'σκύλος|σκύλοι|σκυλί|σκυλιά', cat: 'γάτα|γάτες|γάτος|γάτοι', horse: 'άλογο|άλογα', book: 'βιβλίο|βιβλία',
      key: 'κλειδί|κλειδιά', table: 'τραπέζι|τραπέζια', chair: 'καρέκλα|καρέκλες', window: 'παράθυρο|παράθυρα',
      glass: 'ποτήρι|ποτήρια', bottle: 'μπουκάλι|μπουκάλια', fork: 'πιρούνι|πιρούνια', spoon: 'κουτάλι|κουτάλια',
      sweater: 'πουλόβερ', dress: 'φόρεμα|φορέματα',
      school: 'σχολείο|σχολεία', library: 'βιβλιοθήκη|βιβλιοθήκες', restaurant: 'εστιατόριο|εστιατόρια'
    },
    ro: {
      pear: 'pară|pere', apple: 'măr|mere', strawberry: 'căpșună|căpșuni', banana: 'banană|banane',
      lemon: 'lămâie|lămâi', orange: 'portocală|portocale', tomato: 'roșie|roșii', potato: 'cartof|cartofi',
      cucumber: 'castravete|castraveți', carrot: 'morcov|morcovi', onion: 'ceapă|cepe', egg: 'ou|ouă',
      dog: 'câine|câini', cat: 'pisică|pisici', horse: 'cal|cai', book: 'carte|cărți',
      key: 'cheie|chei', table: 'masă|mese', chair: 'scaun|scaune', window: 'fereastră|ferestre',
      glass: 'pahar|pahare', bottle: 'sticlă|sticle', fork: 'furculiță|furculițe', spoon: 'lingură|linguri',
      sweater: 'pulover|pulovere', tshirt: 'tricou|tricouri', dress: 'rochie|rochii',
      school: 'școală|școli', library: 'bibliotecă|biblioteci', restaurant: 'restaurant|restaurante'
    },
    cs: {
      pear: 'hruška|hrušky', apple: 'jablko|jablka', strawberry: 'jahoda|jahody', banana: 'banán|banány',
      lemon: 'citron|citrony|citrón|citróny', orange: 'pomeranč|pomeranče', tomato: 'rajče|rajčata', potato: 'brambor|brambory|brambora',
      cucumber: 'okurka|okurky', carrot: 'mrkev|mrkve', onion: 'cibule', egg: 'vejce',
      dog: 'pes|psi', cat: 'kočka|kočky', horse: 'kůň|koně', book: 'kniha|knihy',
      key: 'klíč|klíče', table: 'stůl|stoly', chair: 'židle', window: 'okno|okna',
      glass: 'sklenice', bottle: 'láhev|láhve|lahev', fork: 'vidlička|vidličky', spoon: 'lžíce',
      sweater: 'svetr|svetry', tshirt: 'tričko|trička', dress: 'šaty',
      school: 'škola|školy', library: 'knihovna|knihovny', restaurant: 'restaurace'
    },
    hu: {
      pear: 'körte|körték', apple: 'alma|almák', strawberry: 'eper|eprek|szamóca|szamócák', banana: 'banán|banánok',
      lemon: 'citrom|citromok', orange: 'narancs|narancsok', tomato: 'paradicsom|paradicsomok', potato: 'burgonya|burgonyák|krumpli|krumplik',
      cucumber: 'uborka|uborkák', carrot: 'sárgarépa|sárgarépák', onion: 'hagyma|hagymák', egg: 'tojás|tojások',
      dog: 'kutya|kutyák', cat: 'macska|macskák', horse: 'ló|lovak', book: 'könyv|könyvek',
      key: 'kulcs|kulcsok', table: 'asztal|asztalok', chair: 'szék|székek', window: 'ablak|ablakok',
      glass: 'pohár|poharak', bottle: 'palack|palackok', fork: 'villa|villák', spoon: 'kanál|kanalak',
      sweater: 'pulóver|pulóverek',
      school: 'iskola|iskolák', library: 'könyvtár|könyvtárak', restaurant: 'étterem|éttermek'
    },
    ga: {
      pear: 'piorra|piorraí', apple: 'úll|úlla', strawberry: 'sú talún|sútha talún', banana: 'banana',
      lemon: 'líomóid|líomóidí', orange: 'oráiste|oráistí', tomato: 'tráta|trátaí', potato: 'práta|prátaí',
      cucumber: 'cúcamar', carrot: 'cairéad|cairéid', onion: 'oinniún|oinniúin', egg: 'ubh|uibheacha',
      dog: 'madra|madraí', cat: 'cat|cait', horse: 'capall|capaill', book: 'leabhar|leabhair',
      key: 'eochair|eochracha', table: 'bord|boird', chair: 'cathaoir|cathaoireacha', window: 'fuinneog|fuinneoga',
      glass: 'gloine|gloiní', bottle: 'buidéal|buidéil', fork: 'forc|foirc', spoon: 'spúnóg|spúnóga',
      sweater: 'geansaí', tshirt: 't léine|t léinte', dress: 'gúna',
      school: 'scoil|scoileanna', library: 'leabharlann|leabharlanna', restaurant: 'bialann|bialanna'
    },
    cy: {
      pear: 'gellygen|gellyg', apple: 'afal|afalau', strawberry: 'mefusen|mefus', banana: 'banana',
      lemon: 'lemwn', orange: 'oren|orennau', tomato: 'tomato', potato: 'tatws|taten',
      cucumber: 'ciwcymbr', carrot: 'moronen|moron', onion: 'winwnsyn|winwns', egg: 'wy|wyau',
      dog: 'ci|cŵn', cat: 'cath|cathod', horse: 'ceffyl|ceffylau', book: 'llyfr|llyfrau',
      key: 'allwedd|allweddi|goriad|goriadau', table: 'bwrdd|byrddau', chair: 'cadair|cadeiriau', window: 'ffenestr|ffenestri',
      glass: 'gwydr|gwydrau', bottle: 'potel|poteli', fork: 'fforc|ffyrc', spoon: 'llwy|llwyau',
      sweater: 'siwmper', tshirt: 'crys t', dress: 'ffrog',
      school: 'ysgol|ysgolion', library: 'llyfrgell|llyfrgelloedd', restaurant: 'bwyty|bwytai'
    },
    ja: {
      pear: '梨|ナシ', apple: 'りんご|リンゴ|林檎', strawberry: 'いちご|イチゴ|苺', banana: 'バナナ|ばなな',
      lemon: 'レモン|れもん', orange: 'オレンジ', tomato: 'トマト|とまと', potato: 'じゃがいも|ジャガイモ',
      cucumber: 'きゅうり|キュウリ|胡瓜', carrot: 'にんじん|ニンジン|人参', onion: '玉ねぎ|玉葱|たまねぎ|タマネギ', egg: '卵|たまご|タマゴ',
      dog: '犬|いぬ|イヌ', cat: '猫|ねこ|ネコ', horse: '馬|うま|ウマ', book: '本|ほん',
      key: '鍵|かぎ|カギ', table: 'テーブル', chair: '椅子|いす|イス', window: '窓|まど',
      glass: 'グラス|コップ', bottle: '瓶|びん|ビン|ボトル', fork: 'フォーク', spoon: 'スプーン',
      sweater: 'セーター', tshirt: 'tシャツ|ティーシャツ', dress: 'ワンピース|ドレス',
      school: '学校|がっこう', library: '図書館|としょかん', restaurant: 'レストラン'
    },
    zh: {
      pear: '梨|梨子', apple: '苹果', strawberry: '草莓', banana: '香蕉',
      lemon: '柠檬', orange: '橙子|橙', tomato: '西红柿|番茄', potato: '土豆|马铃薯',
      cucumber: '黄瓜|青瓜', carrot: '胡萝卜', onion: '洋葱', egg: '鸡蛋|蛋',
      dog: '狗|小狗', cat: '猫|小猫', horse: '马', book: '书|书本',
      key: '钥匙', table: '桌子|餐桌', chair: '椅子', window: '窗户|窗',
      glass: '玻璃杯', bottle: '瓶子', fork: '叉子', spoon: '勺子|汤匙',
      sweater: '毛衣', tshirt: 't恤', dress: '连衣裙',
      school: '学校', library: '图书馆', restaurant: '餐厅|餐馆'
    },
    'zh-Hant': {
      pear: '梨|梨子', apple: '蘋果', strawberry: '草莓', banana: '香蕉',
      lemon: '檸檬', orange: '橙子|橙|柳橙', tomato: '西紅柿|番茄|蕃茄', potato: '馬鈴薯',
      cucumber: '黃瓜|青瓜|小黃瓜', carrot: '胡蘿蔔|紅蘿蔔', onion: '洋蔥', egg: '雞蛋|蛋',
      dog: '狗|小狗', cat: '貓|小貓', horse: '馬', book: '書|書本',
      key: '鑰匙', table: '桌子|餐桌', chair: '椅子', window: '窗戶|窗',
      glass: '玻璃杯', bottle: '瓶子', fork: '叉子', spoon: '勺子|湯匙',
      sweater: '毛衣', tshirt: 't恤', dress: '連衣裙|洋裝',
      school: '學校', library: '圖書館', restaurant: '餐廳|餐館'
    },
    ko: {
      apple: '사과', strawberry: '딸기', banana: '바나나',
      lemon: '레몬', orange: '오렌지', tomato: '토마토', potato: '감자',
      cucumber: '오이', carrot: '당근', onion: '양파', egg: '달걀|계란',
      dog: '개', cat: '고양이', book: '책', key: '열쇠',
      table: '탁자|테이블|식탁', chair: '의자', window: '창문',
      glass: '유리잔', fork: '포크', spoon: '숟가락|스푼',
      sweater: '스웨터', tshirt: '티셔츠', dress: '원피스|드레스',
      school: '학교', library: '도서관', restaurant: '식당|레스토랑'
    },
    th: {
      pear: 'ลูกแพร์', apple: 'แอปเปิล|แอปเปิ้ล', strawberry: 'สตรอว์เบอร์รี|สตรอเบอร์รี่', banana: 'กล้วย',
      lemon: 'เลมอน', orange: 'ส้ม', tomato: 'มะเขือเทศ', potato: 'มันฝรั่ง',
      cucumber: 'แตงกวา', carrot: 'แครอต|แครอท', onion: 'หัวหอม|หอมหัวใหญ่', egg: 'ไข่',
      dog: 'สุนัข|หมา', cat: 'แมว', horse: 'ม้า', book: 'หนังสือ',
      key: 'กุญแจ|ลูกกุญแจ', table: 'โต๊ะ', chair: 'เก้าอี้', window: 'หน้าต่าง',
      glass: 'แก้วน้ำ', bottle: 'ขวด', fork: 'ส้อม', spoon: 'ช้อน',
      sweater: 'เสื้อไหมพรม', tshirt: 'เสื้อยืด', dress: 'ชุดเดรส',
      school: 'โรงเรียน', library: 'ห้องสมุด', restaurant: 'ร้านอาหาร'
    },
    vi: {
      pear: 'lê|quả lê|trái lê', apple: 'táo|quả táo|trái táo', strawberry: 'dâu tây|quả dâu tây', banana: 'chuối|quả chuối|trái chuối',
      lemon: 'chanh vàng|quả chanh vàng', orange: 'cam|quả cam|trái cam', tomato: 'cà chua|quả cà chua', potato: 'khoai tây|củ khoai tây',
      cucumber: 'dưa chuột|dưa leo', carrot: 'cà rốt|củ cà rốt', onion: 'hành tây|củ hành tây', egg: 'trứng|quả trứng',
      dog: 'chó|con chó', cat: 'mèo|con mèo', horse: 'ngựa|con ngựa', book: 'sách|quyển sách|cuốn sách',
      key: 'chìa khóa|chìa khoá', table: 'cái bàn|bàn ăn', chair: 'ghế|cái ghế', window: 'cửa sổ',
      glass: 'ly thủy tinh|cốc thủy tinh', bottle: 'chai|cái chai', fork: 'nĩa', spoon: 'thìa|muỗng',
      sweater: 'áo len', tshirt: 'áo phông|áo thun', dress: 'váy liền',
      school: 'trường học|trường', library: 'thư viện', restaurant: 'nhà hàng'
    },
    id: {
      pear: 'pir|buah pir', apple: 'apel|buah apel', strawberry: 'stroberi', banana: 'pisang',
      lemon: 'lemon|jeruk lemon', orange: 'jeruk', tomato: 'tomat', potato: 'kentang',
      cucumber: 'mentimun|timun', carrot: 'wortel', onion: 'bawang bombai|bawang bombay', egg: 'telur',
      dog: 'anjing', cat: 'kucing', horse: 'kuda', book: 'buku',
      key: 'kunci', table: 'meja', chair: 'kursi', window: 'jendela',
      glass: 'gelas', bottle: 'botol', fork: 'garpu', spoon: 'sendok',
      sweater: 'sweter', tshirt: 'kaus oblong|kaos oblong', dress: 'gaun',
      school: 'sekolah', library: 'perpustakaan', restaurant: 'restoran|rumah makan'
    },
    ms: {
      pear: 'buah pir', apple: 'epal|buah epal', strawberry: 'strawberi', banana: 'pisang',
      lemon: 'lemon', orange: 'buah oren', tomato: 'tomato', potato: 'kentang|ubi kentang',
      cucumber: 'timun|mentimun', carrot: 'lobak merah', onion: 'bawang besar', egg: 'telur',
      dog: 'anjing', cat: 'kucing', horse: 'kuda', book: 'buku',
      key: 'kunci', table: 'meja', chair: 'kerusi', window: 'tingkap',
      glass: 'gelas', bottle: 'botol', fork: 'garpu', spoon: 'sudu',
      tshirt: 'baju t', dress: 'gaun',
      school: 'sekolah', library: 'perpustakaan', restaurant: 'restoran'
    },
    hi: {
      pear: 'नाशपाती', apple: 'सेब', strawberry: 'स्ट्रॉबेरी', banana: 'केला|केले',
      lemon: 'नींबू|नीबू', orange: 'संतरा|संतरे', tomato: 'टमाटर', potato: 'आलू',
      cucumber: 'खीरा|खीरे', carrot: 'गाजर', onion: 'प्याज़|प्याज', egg: 'अंडा|अंडे',
      dog: 'कुत्ता|कुत्ते', cat: 'बिल्ली', horse: 'घोड़ा|घोड़े', book: 'किताब|पुस्तक',
      key: 'चाबी', table: 'मेज़|मेज', chair: 'कुर्सी', window: 'खिड़की',
      glass: 'गिलास', bottle: 'बोतल', spoon: 'चम्मच',
      sweater: 'स्वेटर', tshirt: 'टी शर्ट|टीशर्ट',
      school: 'स्कूल|विद्यालय', library: 'पुस्तकालय', restaurant: 'रेस्तराँ|रेस्टोरेंट'
    },
    bn: {
      pear: 'নাশপাতি', apple: 'আপেল', strawberry: 'স্ট্রবেরি', banana: 'কলা',
      orange: 'কমলালেবু', tomato: 'টমেটো', potato: 'আলু', cucumber: 'শসা',
      carrot: 'গাজর', onion: 'পেঁয়াজ', egg: 'ডিম',
      dog: 'কুকুর', cat: 'বিড়াল', horse: 'ঘোড়া', book: 'বই',
      key: 'চাবি', table: 'টেবিল', chair: 'চেয়ার', window: 'জানালা',
      glass: 'গ্লাস', bottle: 'বোতল', fork: 'কাঁটাচামচ', spoon: 'চামচ',
      sweater: 'সোয়েটার', tshirt: 'টি শার্ট|টিশার্ট',
      school: 'স্কুল|বিদ্যালয়', library: 'গ্রন্থাগার', restaurant: 'রেস্তোরাঁ'
    },
    ar: {
      pear: 'كمثرى', apple: 'تفاح|تفاحة', strawberry: 'فراولة', banana: 'موز|موزة',
      lemon: 'ليمون|ليمونة', orange: 'برتقال|برتقالة', tomato: 'طماطم|بندورة', potato: 'بطاطس|بطاطا',
      cucumber: 'خيارة', carrot: 'جزرة', onion: 'بصل|بصلة', egg: 'بيض|بيضة',
      dog: 'كلب|كلاب', cat: 'قط|قطة|قطط', horse: 'حصان|أحصنة', book: 'كتاب',
      key: 'مفتاح|مفاتيح', table: 'طاولة|طاولات', chair: 'كرسي|كراسي', window: 'نافذة|نوافذ',
      glass: 'كوب زجاجي', bottle: 'زجاجة|قنينة', fork: 'شوكة', spoon: 'ملعقة',
      sweater: 'كنزة', tshirt: 'تي شيرت|تيشيرت', dress: 'فستان|فساتين',
      school: 'مدرسة|مدارس', library: 'مكتبة', restaurant: 'مطعم|مطاعم'
    },
    he: {
      pear: 'אגס|אגסים', apple: 'תפוח|תפוחים', strawberry: 'תות שדה|תותים', banana: 'בננה|בננות',
      lemon: 'לימון|לימונים', orange: 'תפוז|תפוזים', tomato: 'עגבנייה|עגבניה|עגבניות', potato: 'תפוח אדמה|תפוחי אדמה',
      cucumber: 'מלפפון|מלפפונים', carrot: 'גזר', onion: 'בצל|בצלים', egg: 'ביצה|ביצים',
      dog: 'כלב|כלבה|כלבים', cat: 'חתול|חתולה|חתולים', horse: 'סוס|סוסים', book: 'ספר|ספרים',
      key: 'מפתח|מפתחות', table: 'שולחן|שולחנות', chair: 'כיסא|כסא|כיסאות', window: 'חלון|חלונות',
      glass: 'כוס זכוכית', bottle: 'בקבוק|בקבוקים', fork: 'מזלג|מזלגות', spoon: 'כף|כפות',
      sweater: 'סוודר|סוודרים', tshirt: 'חולצת טי', dress: 'שמלה|שמלות',
      school: 'בית ספר|בתי ספר', library: 'ספרייה|ספריה', restaurant: 'מסעדה|מסעדות'
    },
    tr: {
      pear: 'armut|armutlar', apple: 'elma|elmalar', strawberry: 'çilek|çilekler', banana: 'muz|muzlar',
      lemon: 'limon|limonlar', orange: 'portakal|portakallar', tomato: 'domates|domatesler', potato: 'patates|patatesler',
      cucumber: 'salatalık|salatalıklar', carrot: 'havuç|havuçlar', onion: 'soğan|soğanlar', egg: 'yumurta|yumurtalar',
      dog: 'köpek|köpekler', cat: 'kedi|kediler', book: 'kitap|kitaplar',
      key: 'anahtar|anahtarlar', table: 'masa|masalar', chair: 'sandalye|sandalyeler', window: 'pencere|pencereler',
      glass: 'bardak|bardaklar', bottle: 'şişe|şişeler', fork: 'çatal|çatallar', spoon: 'kaşık|kaşıklar',
      sweater: 'kazak|kazaklar', tshirt: 'tişört|tişörtler', dress: 'elbise|elbiseler',
      school: 'okul|okullar', library: 'kütüphane|kütüphaneler', restaurant: 'restoran|lokanta'
    },
  };

  // White, black, red, yellow, green, blue, orange, purple, pink, brown, grey.
  const colours = Object.freeze({
    'zh-Hant': ['白|白色', '黑|黑色', '紅|紅色', '黃|黃色', '綠|綠色', '藍|藍色', '橙色', '紫|紫色', '粉紅色|粉色', '棕色|褐色', '灰|灰色'],
    ar: [
      'أبيض|بيضاء', 'أسود|سوداء', 'أحمر|حمراء', 'أصفر|صفراء', 'أخضر|خضراء', 'أزرق|زرقاء', 'برتقالي|برتقالية',
      'بنفسجي|بنفسجية', 'وردي|وردية', 'بني|بنية', 'رمادي|رمادية'
    ],
    bn: ['সাদা', 'কালো', 'লাল', 'হলুদ', 'সবুজ', 'নীল', 'কমলা', 'বেগুনি', 'গোলাপি|গোলাপী', 'বাদামি|বাদামী', 'ধূসর'],
    ca: [
      'blanc|blanca|blancs|blanques', 'negre|negra|negres', 'vermell|vermella|vermells|vermelles',
      'groc|groga|grocs|grogues', 'verd|verda|verds|verdes', 'blau|blava|blaus|blaves', 'taronja|taronges',
      'lila|liles', 'rosa|roses', 'marró|marrons', 'gris|grisa|grisos|grises'
    ],
    cs: [
      'bílý|bílá|bílé|bílí|bílou', 'černý|černá|černé|černí|černou', 'červený|červená|červené|červení|červenou',
      'žlutý|žlutá|žluté|žlutí|žlutou', 'zelený|zelená|zelené|zelení|zelenou', 'modrý|modrá|modré|modří|modrou',
      'oranžový|oranžová|oranžové|oranžovou', 'fialový|fialová|fialové|fialovou', 'růžový|růžová|růžové|růžovou',
      'hnědý|hnědá|hnědé|hnědou', 'šedý|šedá|šedé|šedou'
    ],
    cy: [
      'gwyn|wen|gwynion', 'du|ddu|duon', 'coch|goch|cochion', 'melyn|felen', 'gwyrdd|wyrdd|gwerdd|werdd',
      'glas|las', 'oren', 'porffor|borffor', 'pinc|binc', 'brown|frown', 'llwyd|lwyd'
    ],
    da: [
      'hvid|hvidt|hvide', 'sort|sorte', 'rød|rødt|røde', 'gul|gult|gule', 'grøn|grønt|grønne', 'blå|blåt', 'orange',
      'lilla', 'lyserød|lyserødt|lyserøde', 'brun|brunt|brune', 'grå|gråt'
    ],
    de: [
      'weiß|weiße|weißer|weißes|weißen|weißem|weiss|weisse|weisser|weisses|weissen|weissem',
      'schwarz|schwarze|schwarzer|schwarzes|schwarzen|schwarzem', 'rot|rote|roter|rotes|roten|rotem',
      'gelb|gelbe|gelber|gelbes|gelben|gelbem', 'grün|grüne|grüner|grünes|grünen|grünem',
      'blau|blaue|blauer|blaues|blauen|blauem', 'orange|orangefarben|orangefarbene',
      'lila|violett|violette|violetter|violettes|violetten|violettem', 'rosa|pink',
      'braun|braune|brauner|braunes|braunen|braunem', 'grau|graue|grauer|graues|grauen|grauem'
    ],
    el: [
      'άσπρος|άσπρη|άσπρο|άσπροι|άσπρες|άσπρα|λευκός|λευκή|λευκό', 'μαύρος|μαύρη|μαύρο|μαύροι|μαύρες|μαύρα',
      'κόκκινος|κόκκινη|κόκκινο|κόκκινοι|κόκκινες|κόκκινα', 'κίτρινος|κίτρινη|κίτρινο|κίτρινοι|κίτρινες|κίτρινα',
      'πράσινος|πράσινη|πράσινο|πράσινοι|πράσινες|πράσινα', 'μπλε', 'πορτοκαλί', 'μοβ|μωβ', 'ροζ', 'καφέ', 'γκρι'
    ],
    en: ['white', 'black', 'red', 'yellow', 'green', 'blue', 'orange', 'purple', 'pink', 'brown', 'grey|gray'],
    eo: [
      'blanka|blankaj|blankan|blankajn', 'nigra|nigraj|nigran|nigrajn', 'ruĝa|ruĝaj|ruĝan|ruĝajn',
      'flava|flavaj|flavan|flavajn', 'verda|verdaj|verdan|verdajn', 'blua|bluaj|bluan|bluajn',
      'oranĝa|oranĝaj|oranĝan|oranĝajn', 'viola|violaj|violan|violajn',
      'rozkolora|rozkoloraj|rozkoloran|rozkolorajn', 'bruna|brunaj|brunan|brunajn', 'griza|grizaj|grizan|grizajn'
    ],
    es: [
      'blanco|blanca|blancos|blancas', 'negro|negra|negros|negras', 'rojo|roja|rojos|rojas',
      'amarillo|amarilla|amarillos|amarillas', 'verde|verdes', 'azul|azules',
      'naranja|naranjas|anaranjado|anaranjada|anaranjados|anaranjadas',
      'morado|morada|morados|moradas|violeta|violetas', 'rosa|rosas|rosado|rosada|rosados|rosadas',
      'marrón|marrones|café|cafés', 'gris|grises'
    ],
    et: [
      'valge|valged', 'must|mustad', 'punane|punased', 'kollane|kollased', 'roheline|rohelised', 'sinine|sinised',
      'oranž|oranžid', 'lilla|lillad', 'roosa|roosad', 'pruun|pruunid', 'hall|hallid'
    ],
    fi: [
      'valkoinen|valkoiset', 'musta|mustat', 'punainen|punaiset', 'keltainen|keltaiset', 'vihreä|vihreät',
      'sininen|siniset', 'oranssi|oranssit', 'violetti|violetit', 'vaaleanpunainen|vaaleanpunaiset',
      'ruskea|ruskeat', 'harmaa|harmaat'
    ],
    fr: [
      'blanc|blanche|blancs|blanches', 'noir|noire|noirs|noires', 'rouge|rouges', 'jaune|jaunes',
      'vert|verte|verts|vertes', 'bleu|bleue|bleus|bleues', 'orange', 'violet|violette|violets|violettes',
      'rose|roses', 'marron|brun|brune|bruns|brunes', 'gris|grise|grises'
    ],
    ga: [
      'bán|bhán|bána|bhána', 'dubh|dhubh|dubha|dhubha', 'dearg|dhearg|dearga|dhearga', 'buí|bhuí',
      'glas|ghlas|glasa|ghlasa', 'gorm|ghorm|gorma|ghorma', 'oráiste', 'corcra|chorcra', 'bándearg|bhándearg',
      'donn|dhonn|donna|dhonna', 'liath|liatha'
    ],
    gd: [
      'geal|gheal', 'dubh|dhubh', 'dearg|dhearg', 'buidhe|bhuidhe', 'uaine', 'gorm|ghorm', 'orains',
      'purpaidh|phurpaidh', 'pinc|phinc', 'donn|dhonn', 'liath'
    ],
    haw: [
      'keʻokeʻo', 'ʻeleʻele', 'ʻulaʻula', 'melemele', 'ʻōmaʻomaʻo', 'polū', 'ʻalani', 'poni', 'ʻākala', 'mākuʻe',
      'hina'
    ],
    he: [
      'לבן|לבנה|לבנים|לבנות', 'שחור|שחורה|שחורים|שחורות', 'אדום|אדומה|אדומים|אדומות', 'צהוב|צהובה|צהובים|צהובות',
      'ירוק|ירוקה|ירוקים|ירוקות', 'כחול|כחולה|כחולים|כחולות', 'כתום|כתומה|כתומים|כתומות',
      'סגול|סגולה|סגולים|סגולות', 'ורוד|ורודה|ורודים|ורודות', 'חום|חומה|חומים|חומות', 'אפור|אפורה|אפורים|אפורות'
    ],
    hi: [
      'सफेद|सफ़ेद', 'काला|काली|काले', 'लाल', 'पीला|पीली|पीले', 'हरा|हरी|हरे', 'नीला|नीली|नीले', 'नारंगी', 'बैंगनी',
      'गुलाबी', 'भूरा|भूरी|भूरे', 'धूसर'
    ],
    hr: [
      'bijel|bijeli|bijela|bijelo|bijele|bijelu', 'crn|crni|crna|crno|crne|crnu',
      'crven|crveni|crvena|crveno|crvene|crvenu', 'žut|žuti|žuta|žuto|žute|žutu',
      'zelen|zeleni|zelena|zeleno|zelene|zelenu', 'plav|plavi|plava|plavo|plave|plavu',
      'narančast|narančasti|narančasta|narančasto', 'ljubičast|ljubičasti|ljubičasta|ljubičasto',
      'ružičast|ružičasti|ružičasta|ružičasto', 'smeđ|smeđi|smeđa|smeđe|smeđu', 'siv|sivi|siva|sivo|sive|sivu'
    ],
    hu: [
      'fehér|fehérek', 'fekete|feketék', 'piros|pirosak|vörös|vörösek', 'sárga|sárgák', 'zöld|zöldek', 'kék|kékek',
      'narancssárga|narancssárgák', 'lila|lilák', 'rózsaszín|rózsaszínek', 'barna|barnák', 'szürke|szürkék'
    ],
    id: [
      'putih', 'hitam', 'merah', 'kuning', 'hijau', 'biru', 'oranye|jingga', 'ungu', 'merah muda|merah jambu',
      'cokelat|coklat', 'abu-abu'
    ],
    is: [
      'hvítur|hvít|hvítt|hvítir|hvítar', 'svartur|svört|svart|svartir|svartar', 'rauður|rauð|rautt|rauðir|rauðar',
      'gulur|gul|gult|gulir|gular', 'grænn|græn|grænt|grænir|grænar', 'blár|blá|blátt|bláir|bláar',
      'appelsínugulur|appelsínugul|appelsínugult', 'fjólublár|fjólublá|fjólublátt', 'bleikur|bleik|bleikt',
      'brúnn|brún|brúnt', 'grár|grá|grátt'
    ],
    it: [
      'bianco|bianca|bianchi|bianche', 'nero|nera|neri|nere', 'rosso|rossa|rossi|rosse',
      'giallo|gialla|gialli|gialle', 'verde|verdi', 'blu', 'arancione|arancioni', 'viola', 'rosa',
      'marrone|marroni', 'grigio|grigia|grigi|grigie'
    ],
    ja: [
      '白|白い|しろ|しろい', '黒|黒い|くろ|くろい', '赤|赤い|あか|あかい', '黄色|黄色い|きいろ|きいろい', '緑|緑色|みどり', '青|青い|あお|あおい', 'オレンジ色|オレンジ',
      '紫|紫色|むらさき', 'ピンク|桃色', '茶色|茶色い|ちゃいろ', '灰色|グレー'
    ],
    ko: [
      '흰색|하얀색|흰|하얀', '검은색|검정색|검정|검은|까만색|까만', '빨간색|빨강|빨간|붉은색|붉은', '노란색|노랑|노란', '초록색|초록|녹색', '파란색|파랑|파란', '주황색|주황',
      '보라색|보라', '분홍색|분홍|핑크색', '갈색', '회색'
    ],
    lt: [
      'baltas|balta|balti|baltos|baltą', 'juodas|juoda|juodi|juodos|juodą',
      'raudonas|raudona|raudoni|raudonos|raudoną', 'geltonas|geltona|geltoni|geltonos|geltoną',
      'žalias|žalia|žali|žalios|žalią', 'mėlynas|mėlyna|mėlyni|mėlynos|mėlyną',
      'oranžinis|oranžinė|oranžiniai|oranžinės', 'violetinis|violetinė|violetiniai|violetinės',
      'rožinis|rožinė|rožiniai|rožinės', 'rudas|ruda|rudi|rudos|rudą', 'pilkas|pilka|pilki|pilkos|pilką'
    ],
    lv: [
      'balts|balta|balti|baltas', 'melns|melna|melni|melnas', 'sarkans|sarkana|sarkani|sarkanas',
      'dzeltens|dzeltena|dzelteni|dzeltenas', 'zaļš|zaļa|zaļi|zaļas', 'zils|zila|zili|zilas',
      'oranžs|oranža|oranži|oranžas', 'violets|violeta|violeti|violetas', 'rozā', 'brūns|brūna|brūni|brūnas',
      'pelēks|pelēka|pelēki|pelēkas'
    ],
    mi: [
      'mā', 'pango|mangu', 'whero', 'kōwhai', 'kākāriki', 'kikorangi', 'karaka', 'waiporoporo', 'māwhero',
      'parauri', 'kiwikiwi'
    ],
    ms: ['putih', 'hitam', 'merah', 'kuning', 'hijau', 'biru', 'jingga|oren', 'ungu', 'merah jambu', 'coklat', 'kelabu'],
    nb: [
      'hvit|hvitt|hvite', 'svart|svarte|sort|sorte', 'rød|rødt|røde', 'gul|gult|gule', 'grønn|grønt|grønne',
      'blå|blått', 'oransje', 'lilla', 'rosa', 'brun|brunt|brune', 'grå|grått'
    ],
    nl: [
      'wit|witte', 'zwart|zwarte', 'rood|rode', 'geel|gele', 'groen|groene', 'blauw|blauwe', 'oranje',
      'paars|paarse', 'roze', 'bruin|bruine', 'grijs|grijze'
    ],
    nn: [
      'kvit|kvitt|kvite', 'svart|svarte', 'raud|raudt|raude', 'gul|gult|gule', 'grøn|grønt|grøne', 'blå|blått',
      'oransje', 'lilla', 'rosa', 'brun|brunt|brune', 'grå|grått'
    ],
    no: [
      'hvit|hvitt|hvite', 'svart|svarte|sort|sorte', 'rød|rødt|røde', 'gul|gult|gule', 'grønn|grønt|grønne',
      'blå|blått', 'oransje', 'lilla', 'rosa', 'brun|brunt|brune', 'grå|grått'
    ],
    pl: [
      'biały|biała|białe|białą|biali', 'czarny|czarna|czarne|czarną|czarni',
      'czerwony|czerwona|czerwone|czerwoną|czerwoni', 'żółty|żółta|żółte|żółtą', 'zielony|zielona|zielone|zieloną',
      'niebieski|niebieska|niebieskie|niebieską', 'pomarańczowy|pomarańczowa|pomarańczowe|pomarańczową',
      'fioletowy|fioletowa|fioletowe|fioletową', 'różowy|różowa|różowe|różową', 'brązowy|brązowa|brązowe|brązową',
      'szary|szara|szare|szarą'
    ],
    pt: [
      'branco|branca|brancos|brancas', 'preto|preta|pretos|pretas|negro|negra|negros|negras',
      'vermelho|vermelha|vermelhos|vermelhas', 'amarelo|amarela|amarelos|amarelas', 'verde|verdes', 'azul|azuis',
      'laranja|alaranjado|alaranjada|alaranjados|alaranjadas', 'roxo|roxa|roxos|roxas|violeta', 'rosa|cor-de-rosa',
      'castanho|castanha|castanhos|castanhas|marrom|marrons', 'cinza|cinzento|cinzenta|cinzentos|cinzentas'
    ],
    ro: [
      'alb|albă|albi|albe', 'negru|neagră|negri|negre', 'roșu|roșie|roșii', 'galben|galbenă|galbeni|galbene',
      'verde|verzi', 'albastru|albastră|albaștri|albastre', 'portocaliu|portocalie|portocalii',
      'mov|violet|violetă|violeți|violete', 'roz', 'maro', 'gri'
    ],
    ru: [
      'белый|белая|белое|белые|белую', 'чёрный|чёрная|чёрное|чёрные|чёрную|черный|черная|черное|черные|черную',
      'красный|красная|красное|красные|красную',
      'жёлтый|жёлтая|жёлтое|жёлтые|жёлтую|желтый|желтая|желтое|желтые|желтую',
      'зелёный|зелёная|зелёное|зелёные|зелёную|зеленый|зеленая|зеленое|зеленые|зеленую',
      'синий|синяя|синее|синие|синюю', 'оранжевый|оранжевая|оранжевое|оранжевые|оранжевую',
      'фиолетовый|фиолетовая|фиолетовое|фиолетовые|фиолетовую', 'розовый|розовая|розовое|розовые|розовую',
      'коричневый|коричневая|коричневое|коричневые|коричневую', 'серый|серая|серое|серые|серую'
    ],
    sk: [
      'biely|biela|biele|bieli|bielu', 'čierny|čierna|čierne|čierni|čiernu',
      'červený|červená|červené|červení|červenú', 'žltý|žltá|žlté|žltú', 'zelený|zelená|zelené|zelenú',
      'modrý|modrá|modré|modrú', 'oranžový|oranžová|oranžové|oranžovú', 'fialový|fialová|fialové|fialovú',
      'ružový|ružová|ružové|ružovú', 'hnedý|hnedá|hnedé|hnedú', 'sivý|sivá|sivé|sivú'
    ],
    sl: [
      'bel|bela|belo|beli|bele', 'črn|črna|črno|črni|črne', 'rdeč|rdeča|rdeče|rdeči|rdečo',
      'rumen|rumena|rumeno|rumeni|rumene', 'zelen|zelena|zeleno|zeleni|zelene', 'moder|modra|modro|modri|modre',
      'oranžen|oranžna|oranžno|oranžni|oranžne', 'vijoličen|vijolična|vijolično|vijolični|vijolične',
      'rožnat|rožnata|rožnato|rožnati|rožnate', 'rjav|rjava|rjavo|rjavi|rjave', 'siv|siva|sivo|sivi|sive'
    ],
    sv: [
      'vit|vitt|vita', 'svart|svarta', 'röd|rött|röda', 'gul|gult|gula', 'grön|grönt|gröna', 'blå|blått|blåa',
      'orange', 'lila', 'rosa', 'brun|brunt|bruna', 'grå|grått|gråa'
    ],
    th: [
      'ขาว|สีขาว', 'ดำ|สีดำ', 'แดง|สีแดง', 'เหลือง|สีเหลือง', 'เขียว|สีเขียว', 'น้ำเงิน|สีน้ำเงิน', 'สีส้ม',
      'ม่วง|สีม่วง', 'ชมพู|สีชมพู', 'น้ำตาล|สีน้ำตาล', 'เทา|สีเทา'
    ],
    tr: ['beyaz', 'siyah', 'kırmızı', 'sarı', 'yeşil', 'mavi', 'turuncu', 'mor', 'pembe', 'kahverengi', 'gri'],
    uk: [
      'білий|біла|біле|білі|білу', 'чорний|чорна|чорне|чорні|чорну', 'червоний|червона|червоне|червоні|червону',
      'жовтий|жовта|жовте|жовті|жовту', 'зелений|зелена|зелене|зелені|зелену', 'синій|синя|синє|сині|синю',
      'помаранчевий|помаранчева|помаранчеве|помаранчеві|помаранчеву',
      'фіолетовий|фіолетова|фіолетове|фіолетові|фіолетову', 'рожевий|рожева|рожеве|рожеві|рожеву',
      'коричневий|коричнева|коричневе|коричневі|коричневу', 'сірий|сіра|сіре|сірі|сіру'
    ],
    vi: [
      'trắng|màu trắng', 'đen|màu đen', 'đỏ|màu đỏ', 'vàng|màu vàng',
      'xanh lá|xanh lá cây|màu xanh lá|màu xanh lá cây', 'xanh dương|xanh da trời|màu xanh dương|màu xanh da trời',
      'cam|màu cam', 'tím|màu tím', 'hồng|màu hồng', 'nâu|màu nâu', 'xám|màu xám'
    ],
    zh: ['白|白色', '黑|黑色', '红|红色', '黄|黄色', '绿|绿色', '蓝|蓝色', '橙色', '紫|紫色', '粉红色|粉色', '棕色|褐色', '灰|灰色']
  });
  for (const forms of Object.values(colours)) Object.freeze(forms);

  // Big, small. Each column contains positive forms only.
  const size = Object.freeze({
    'zh-Hant': ['大', '小'],
    ar: ['كبير|كبيرة|كبار', 'صغير|صغيرة|صغار'],
    bn: ['বড়|বড়ো', 'ছোট|ছোটো'],
    ca: ['gran|grans', 'petit|petita|petits|petites'],
    cs: ['velký|velká|velké|velcí|velkou', 'malý|malá|malé|malí|malou'],
    cy: ['mawr|fawr|mawrion', 'bach|fach|bychan|fechan'],
    da: ['stor|stort|store', 'lille|små'],
    de: [
      'groß|große|großer|großes|großen|großem|gross|grosse|grosser|grosses|grossen|grossem',
      'klein|kleine|kleines|kleinen|kleinem'
    ],
    el: ['μεγάλος|μεγάλη|μεγάλο|μεγάλοι|μεγάλες|μεγάλα', 'μικρός|μικρή|μικρό|μικροί|μικρές|μικρά'],
    en: ['big|large', 'small|little'],
    eo: ['granda|grandaj|grandan|grandajn', 'malgranda|malgrandaj|malgrandan|malgrandajn'],
    es: ['grande|grandes', 'pequeño|pequeña|pequeños|pequeñas'],
    et: ['suur|suured|suure|suurt', 'väike|väikesed|väikese|väikest'],
    fi: ['iso|isot|isoa|ison|isoja|suuri|suuret|suurta|suuren|suuria', 'pieni|pienet|pientä|pienen|pieniä'],
    fr: ['grand|grande|grands|grandes|gros|grosse|grosses', 'petit|petite|petits|petites'],
    ga: ['mór|mhór|móra|mhóra', 'beag|bheag|beaga|bheaga'],
    gd: ['mòr|mhòr|mòra|mhòra', 'beag|bheag|beaga|bheaga'],
    haw: ['nui', 'liʻiliʻi'],
    he: ['גדול|גדולה|גדולים|גדולות', 'קטן|קטנה|קטנים|קטנות'],
    hi: ['बड़ा|बड़ी|बड़े', 'छोटा|छोटी|छोटे'],
    hr: ['velik|veliki|velika|veliko|velike|veliku', 'mali|mala|malo|male|malu'],
    hu: ['nagy|nagyok|nagyot', 'kicsi|kicsik|kis'],
    id: ['besar', 'kecil'],
    is: ['stór|stórt|stórir|stórar|stóri|stóra|stóru', 'lítill|lítil|lítið|litlir|litlar|litli|litla|litlu'],
    it: ['grande|grandi|grosso|grossa|grossi|grosse', 'piccolo|piccola|piccoli|piccole'],
    ja: ['大きい|大きな|おおきい|おおきな', '小さい|小さな|ちいさい|ちいさな'],
    ko: ['크다|큰|커요|큽니다|커', '작다|작은|작아요|작습니다|작아'],
    lt: ['didelis|didelė|dideli|didelės|didelį|didelę', 'mažas|maža|maži|mažos|mažą'],
    lv: ['liels|liela|lieli|lielas|lielu', 'mazs|maza|mazi|mazas|mazu'],
    mi: ['nui', 'iti|itiiti'],
    ms: ['besar', 'kecil'],
    nb: ['stor|stort|store', 'liten|lita|lite|lille|små'],
    nl: ['groot|grote', 'klein|kleine'],
    nn: ['stor|stort|store', 'liten|lita|lite|vesle|små'],
    no: ['stor|stort|store', 'liten|lita|lite|lille|små'],
    pl: ['duży|duża|duże|duzi|dużą|wielki|wielka|wielkie|wielką', 'mały|mała|małe|mali|małą'],
    pt: ['grande|grandes', 'pequeno|pequena|pequenos|pequenas'],
    ro: ['mare|mari', 'mic|mică|mici'],
    ru: [
      'большой|большая|большое|большие|большую|большого|больших',
      'маленький|маленькая|маленькое|маленькие|маленькую|маленького|маленьких'
    ],
    sk: ['veľký|veľká|veľké|veľkí|veľkú', 'malý|malá|malé|malí|malú'],
    sl: ['velik|veliki|velika|veliko|velike', 'majhen|majhna|majhno|majhni|majhne'],
    sv: ['stor|stort|stora', 'liten|litet|lilla|lille|små'],
    th: ['ใหญ่', 'เล็ก'],
    tr: ['büyük', 'küçük'],
    uk: [
      'великий|велика|велике|великі|велику',
      'малий|мала|мале|малі|малу|маленький|маленька|маленьке|маленькі|маленьку'
    ],
    vi: ['lớn|to', 'nhỏ|bé'],
    zh: ['大', '小']
  });
  for (const forms of Object.values(size)) Object.freeze(forms);

  // Expensive, inexpensive. Keep expressions such as “bon marché” together.
  const price = Object.freeze({
    'zh-Hant': ['昂貴|貴', '便宜|廉價'],
    ar: ['غالي|غالية|غالٍ|غال|باهظ|باهظة', 'رخيص|رخيصة'],
    bn: ['দামি|দামী', 'সস্তা'],
    ca: ['car|cara|cars|cares', 'barat|barata|barats|barates'],
    cs: ['drahý|drahá|drahé|drahou', 'levný|levná|levné|levnou'],
    cy: ['drud|ddrud', 'rhad|rad'],
    da: ['dyr|dyrt|dyre', 'billig|billigt|billige'],
    de: ['teuer|teure|teures|teuren|teurem', 'billig|billige|billiges|billigen|billigem|günstig|preiswert'],
    el: [
      'ακριβός|ακριβή|ακριβό|ακριβοί|ακριβές|ακριβά',
      'φθηνός|φθηνή|φθηνό|φθηνοί|φθηνές|φθηνά|φτηνός|φτηνή|φτηνό|φτηνοί|φτηνές|φτηνά'
    ],
    en: ['expensive|pricey|pricy|costly', 'cheap|inexpensive'],
    eo: ['multekosta|multekostaj|multekostan|multekostajn', 'malmultekosta|malmultekostaj|malmultekostan|malmultekostajn'],
    es: ['caro|cara|caros|caras|costoso|costosa|costosos|costosas', 'barato|barata|baratos|baratas'],
    et: ['kallis|kallid|kallist|kalli', 'odav|odavad|odavat|odava'],
    fi: [
      'kallis|kalliit|kallista|kalliin|kalliita',
      'halpa|halvat|halpaa|halvan|halpoja|edullinen|edulliset|edullista|edullisia'
    ],
    fr: ['cher|chère|chers|chères|coûteux|coûteuse|coûteuses', 'bon marché|peu cher|peu chère|peu chers|peu chères'],
    ga: ['daor|dhaor|daora|dhaora', 'saor|shaor|saora|shaora'],
    gd: ['daor|dhaor|daora|dhaora', 'saor|shaor|saora|shaora'],
    haw: ['pipiʻi', 'makepono'],
    he: ['יקר|יקרה|יקרים|יקרות', 'זול|זולה|זולים|זולות'],
    hi: ['महँगा|महँगी|महँगे|महंगा|महंगी|महंगे', 'सस्ता|सस्ती|सस्ते'],
    hr: ['skup|skupi|skupa|skupo|skupe|skupu', 'jeftin|jeftini|jeftina|jeftino|jeftine|jeftinu'],
    hu: ['drága|drágák|drágát', 'olcsó|olcsók|olcsót'],
    id: ['mahal', 'murah'],
    is: ['dýr|dýrt|dýrir|dýrar|dýri|dýra|dýru', 'ódýr|ódýrt|ódýrir|ódýrar|ódýri|ódýra|ódýru'],
    it: [
      'caro|cara|cari|care|costoso|costosa|costosi|costose',
      'economico|economica|economici|economiche|a buon mercato|poco costoso|poco costosa|poco costosi|poco costose'
    ],
    ja: ['高価|高価な|高い|たかい', '安い|やすい|安価|安価な'],
    ko: ['비싸다|비싼|비싸요|비쌉니다|비싸', '싸다|싼|싸요|쌉니다|싸|저렴하다|저렴한|저렴해요|저렴합니다'],
    lt: ['brangus|brangi|brangūs|brangios|brangų|brangią', 'pigus|pigi|pigūs|pigios|pigų|pigią'],
    lv: ['dārgs|dārga|dārgi|dārgas|dārgu', 'lēts|lēta|lēti|lētas|lētu'],
    mi: ['nui te utu', 'iti te utu'],
    ms: ['mahal', 'murah'],
    nb: ['dyr|dyrt|dyre', 'billig|billige'],
    nl: ['duur|dure', 'goedkoop|goedkope'],
    nn: ['dyr|dyrt|dyre', 'billeg|billege'],
    no: ['dyr|dyrt|dyre', 'billig|billige'],
    pl: ['drogi|droga|drogie|drogą', 'tani|tania|tanie|tanią'],
    pt: ['caro|cara|caros|caras', 'barato|barata|baratos|baratas'],
    ro: ['scump|scumpă|scumpi|scumpe', 'ieftin|ieftină|ieftini|ieftine'],
    ru: [
      'дорогой|дорогая|дорогое|дорогие|дорогую|дорого',
      'дешёвый|дешёвая|дешёвое|дешёвые|дешёвую|дёшево|дешевый|дешевая|дешевое|дешевые|дешевую|дешево|' +
      'недорогой|недорогая|недорогое|недорогие|недорогую|недорого'
    ],
    sk: ['drahý|drahá|drahé|drahú', 'lacný|lacná|lacné|lacnú'],
    sl: ['drag|dragi|draga|drago|drage', 'poceni'],
    sv: ['dyr|dyrt|dyra', 'billig|billigt|billiga'],
    th: ['แพง|ราคาแพง', 'ราคาถูก|ถูก'],
    tr: ['pahalı', 'ucuz'],
    uk: ['дорогий|дорога|дороге|дорогі|дорогу|дорого', 'дешевий|дешева|дешеве|дешеві|дешеву|дешево'],
    vi: ['đắt|mắc|đắt tiền', 'rẻ|rẻ tiền'],
    zh: ['昂贵|贵', '便宜|廉价']
  });
  for (const forms of Object.values(price)) Object.freeze(forms);

  // Hot, cold, fast, slow, open, closed.
  const contrasts = Object.freeze({
    'zh-Hant': ['熱', '冷', '快', '慢', '開|開著', '關|關著'],
    ar: [
      'ساخن|ساخنة|حار|حارة', 'بارد|باردة', 'سريع|سريعة', 'بطيء|بطيئة', 'مفتوح|مفتوحة', 'مغلق|مغلقة'
    ],
    bn: ['গরম', 'ঠান্ডা|ঠাণ্ডা', 'দ্রুত', 'ধীর', 'খোলা', 'বন্ধ'],
    ca: [
      'calent|calenta|calents|calentes', 'fred|freda|freds|fredes', 'ràpid|ràpida|ràpids|ràpides',
      'lent|lenta|lents|lentes', 'obert|oberta|oberts|obertes', 'tancat|tancada|tancats|tancades'
    ],
    cs: [
      'horký|horká|horké', 'studený|studená|studené', 'rychlý|rychlá|rychlé|rychlí', 'pomalý|pomalá|pomalé|pomalí',
      'otevřený|otevřená|otevřené|otevřeno', 'zavřený|zavřená|zavřené|zavřeno'
    ],
    cy: ['poeth|boeth', 'oer', 'cyflym|gyflym', 'araf', 'agored|ar agor', 'ar gau|caeedig'],
    da: [
      'varm|varmt|varme', 'kold|koldt|kolde', 'hurtig|hurtigt|hurtige', 'langsom|langsomt|langsomme',
      'åben|åbent|åbne', 'lukket|lukkede'
    ],
    de: ['heiß|heiss', 'kalt', 'schnell', 'langsam', 'offen|geöffnet', 'geschlossen'],
    el: [
      'ζεστός|ζεστή|ζεστό|ζεστοί|ζεστές|ζεστά', 'κρύος|κρύα|κρύο|κρύοι|κρύες',
      'γρήγορος|γρήγορη|γρήγορο|γρήγοροι|γρήγορες|γρήγορα', 'αργός|αργή|αργό|αργοί|αργές|αργά',
      'ανοιχτός|ανοιχτή|ανοιχτό|ανοιχτοί|ανοιχτές|ανοιχτά', 'κλειστός|κλειστή|κλειστό|κλειστοί|κλειστές|κλειστά'
    ],
    en: ['hot', 'cold', 'fast|quick', 'slow', 'open', 'closed|shut'],
    eo: ['varma|varmaj', 'malvarma|malvarmaj', 'rapida|rapidaj', 'malrapida|malrapidaj', 'malfermita|malfermitaj', 'fermita|fermitaj'],
    es: [
      'caliente|calientes', 'frío|fría|fríos|frías', 'rápido|rápida|rápidos|rápidas', 'lento|lenta|lentos|lentas',
      'abierto|abierta|abiertos|abiertas', 'cerrado|cerrada|cerrados|cerradas'
    ],
    et: ['kuum|kuumad', 'külm|külmad', 'kiire|kiired', 'aeglane|aeglased', 'avatud|lahti', 'suletud|kinni'],
    fi: [
      'kuuma|kuumat|kuumaa|kuumia', 'kylmä|kylmät|kylmää|kylmiä', 'nopea|nopeat|nopeaa|nopeita',
      'hidas|hitaat|hidasta|hitaita', 'auki|avoin|avoimet', 'kiinni|suljettu|suljetut'
    ],
    fr: [
      'chaud|chaude|chauds|chaudes', 'froid|froide|froids|froides', 'rapide|rapides', 'lent|lente|lents|lentes',
      'ouvert|ouverte|ouverts|ouvertes', 'fermé|fermée|fermés|fermées'
    ],
    ga: ['te', 'fuar', 'tapa|gasta', 'mall', 'oscailte|ar oscailt', 'dúnta|iata'],
    gd: ['teth', 'fuar', 'luath', 'slaodach', 'fosgailte', 'dùinte'],
    haw: ['wela', 'anu|anuanu', 'wikiwiki|wiki', 'lohi', 'hāmama', 'pani ʻia'],
    he: [
      'חם|חמה|חמים|חמות', 'קר|קרה|קרים|קרות', 'מהיר|מהירה|מהירים|מהירות', 'איטי|איטית|איטיים|איטיות',
      'פתוח|פתוחה|פתוחים|פתוחות', 'סגור|סגורה|סגורים|סגורות'
    ],
    hi: ['गरम|गर्म', 'ठंडा|ठंडी|ठंडे', 'तेज़|तेज', 'धीमा|धीमी|धीमे', 'खुला|खुली|खुले', 'बंद|बन्द'],
    hr: [
      'vruć|vruća|vruće|vrući', 'hladan|hladna|hladno|hladni|hladne', 'brz|brza|brzo|brzi|brze',
      'spor|spora|sporo|spori|spore', 'otvoren|otvorena|otvoreno|otvoreni|otvorene',
      'zatvoren|zatvorena|zatvoreno|zatvoreni|zatvorene'
    ],
    hu: ['forró|forrók', 'hideg|hidegek', 'gyors|gyorsak', 'lassú|lassúak', 'nyitva|nyitott', 'zárva|zárt'],
    id: ['panas', 'dingin', 'cepat', 'lambat', 'terbuka|buka', 'tertutup|tutup'],
    is: [
      'heitur|heit|heitt|heitir|heitar', 'kaldur|köld|kalt|kaldir|kaldar', 'hraður|hröð|hratt|hraðir|hraðar',
      'hægur|hæg|hægt|hægir|hægar', 'opinn|opin|opið|opnir|opnar', 'lokaður|lokuð|lokað|lokaðir|lokaðar'
    ],
    it: [
      'caldo|calda|caldi|calde', 'freddo|fredda|freddi|fredde', 'veloce|veloci|rapido|rapida|rapidi|rapide',
      'lento|lenta|lenti|lente', 'aperto|aperta|aperti|aperte', 'chiuso|chiusa|chiusi|chiuse'
    ],
    ja: [
      '暑い|熱い|あつい', '寒い|冷たい|さむい|つめたい', '速い|はやい', '遅い|おそい',
      '開いている|開いています|あいている|あいています', '閉まっている|閉まっています|しまっている|しまっています'
    ],
    ko: [
      '덥다|더워요|덥습니다|뜨겁다|뜨거워요|뜨겁습니다', '춥다|추워요|춥습니다|차갑다|차가워요|차갑습니다',
      '빠르다|빨라요|빠릅니다', '느리다|느려요|느립니다',
      '열려 있다|열려 있어요|열려 있습니다', '닫혀 있다|닫혀 있어요|닫혀 있습니다'
    ],
    lt: [
      'karštas|karšta|karšti|karštos', 'šaltas|šalta|šalti|šaltos', 'greitas|greita|greiti|greitos',
      'lėtas|lėta|lėti|lėtos', 'atidarytas|atidaryta|atidaryti|atidarytos|atviras|atvira|atviri|atviros',
      'uždarytas|uždaryta|uždaryti|uždarytos|uždaras|uždara|uždari|uždaros'
    ],
    lv: [
      'karsts|karsta|karsti|karstas', 'auksts|auksta|auksti|aukstas', 'ātrs|ātra|ātri|ātras',
      'lēns|lēna|lēni|lēnas', 'atvērts|atvērta|atvērti|atvērtas', 'slēgts|slēgta|slēgti|slēgtas|ciet'
    ],
    mi: ['wera', 'makariri', 'tere', 'pōturi', 'tuwhera|tuhera', 'kati'],
    ms: ['panas', 'sejuk|dingin', 'cepat|laju|pantas', 'lambat|perlahan', 'terbuka|dibuka', 'tertutup|ditutup'],
    nb: [
      'varm|varmt|varme', 'kald|kaldt|kalde', 'rask|raskt|raske', 'langsom|langsomt|langsomme|treg|tregt|trege',
      'åpen|åpent|åpne', 'stengt|stengte|lukket|lukkede'
    ],
    nl: ['heet', 'koud', 'snel', 'langzaam|traag', 'open|geopend', 'gesloten|dicht'],
    nn: [
      'varm|varmt|varme', 'kald|kaldt|kalde', 'rask|raskt|raske', 'sein|seint|seine',
      'open|ope|opent|opne', 'stengd|stengt|stengde|lukka'
    ],
    no: [
      'varm|varmt|varme', 'kald|kaldt|kalde', 'rask|raskt|raske', 'langsom|langsomt|langsomme|treg|tregt|trege',
      'åpen|åpent|åpne', 'stengt|stengte|lukket|lukkede'
    ],
    pl: [
      'gorący|gorąca|gorące', 'zimny|zimna|zimne|zimni', 'szybki|szybka|szybkie|szybcy',
      'wolny|wolna|wolne|wolni|powolny|powolna|powolne|powolni',
      'otwarty|otwarta|otwarte|otwarci', 'zamknięty|zamknięta|zamknięte|zamknięci'
    ],
    pt: [
      'quente|quentes', 'frio|fria|frios|frias', 'rápido|rápida|rápidos|rápidas', 'lento|lenta|lentos|lentas',
      'aberto|aberta|abertos|abertas', 'fechado|fechada|fechados|fechadas'
    ],
    ro: [
      'fierbinte|fierbinți', 'rece|reci', 'rapid|rapidă|rapizi|rapide', 'lent|lentă|lenți|lente',
      'deschis|deschisă|deschiși|deschise', 'închis|închisă|închiși|închise'
    ],
    ru: [
      'горячий|горячая|горячее|горячие|жарко', 'холодный|холодная|холодное|холодные|холодно',
      'быстрый|быстрая|быстрое|быстрые', 'медленный|медленная|медленное|медленные',
      'открыт|открыта|открыто|открыты|открытый|открытая|открытое|открытые',
      'закрыт|закрыта|закрыто|закрыты|закрытый|закрытая|закрытое|закрытые'
    ],
    sk: [
      'horúci|horúca|horúce', 'studený|studená|studené', 'rýchly|rýchla|rýchle|rýchli',
      'pomalý|pomalá|pomalé|pomalí', 'otvorený|otvorená|otvorené|otvorení', 'zatvorený|zatvorená|zatvorené|zatvorení'
    ],
    sl: [
      'vroč|vroča|vroče|vroči', 'hladen|hladna|hladno|hladni|hladne|mrzel|mrzla|mrzlo|mrzli|mrzle',
      'hiter|hitra|hitro|hitri|hitre', 'počasen|počasna|počasno|počasni|počasne',
      'odprt|odprta|odprto|odprti|odprte', 'zaprt|zaprta|zaprto|zaprti|zaprte'
    ],
    sv: [
      'varm|varmt|varma|het|hett|heta', 'kall|kallt|kalla', 'snabb|snabbt|snabba', 'långsam|långsamt|långsamma',
      'öppen|öppet|öppna', 'stängd|stängt|stängda'
    ],
    th: ['ร้อน', 'เย็น|หนาว', 'เร็ว', 'ช้า', 'เปิด|เปิดอยู่', 'ปิด|ปิดอยู่'],
    tr: ['sıcak', 'soğuk', 'hızlı|çabuk', 'yavaş', 'açık', 'kapalı'],
    uk: [
      'гарячий|гаряча|гаряче|гарячі|спекотно', 'холодний|холодна|холодне|холодні|холодно',
      'швидкий|швидка|швидке|швидкі', 'повільний|повільна|повільне|повільні',
      'відкритий|відкрита|відкрите|відкриті|відчинений|відчинена|відчинене|відчинені',
      'закритий|закрита|закрите|закриті|зачинений|зачинена|зачинене|зачинені'
    ],
    vi: ['nóng', 'lạnh', 'nhanh', 'chậm', 'mở|đang mở', 'đóng|đã đóng'],
    zh: ['热', '冷', '快', '慢', '开|开着', '关|关着']
  });
  for (const forms of Object.values(contrasts)) Object.freeze(forms);

  const pair = start => Object.freeze(Object.fromEntries(Object.entries(contrasts)
    .map(([code, row]) => [code, Object.freeze(row.slice(start, start + 2))])));
  globalThis.RecallMeanings = Object.freeze({
    colour: colours, size, price, temperature: pair(0), speed: pair(2), openness: pair(4)
  });

  for (const vocabulary of Object.values(nouns)) Object.freeze(vocabulary);
  globalThis.RecallVocabulary = Object.freeze(nouns);
  if (typeof module !== 'undefined' && module.exports) module.exports = globalThis.RecallVocabulary;
})();
