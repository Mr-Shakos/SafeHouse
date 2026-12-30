'use strict';

// Chapter identifiers are shared by both languages and the homepage.
function handbook(lang) {
  const t = (en, nl) => lang === 'nl' ? nl : en;
  const indexFile = globalThis.location?.protocol === 'file:' ? 'index.html' : '';
  const site = (path, suffix = '') =>
    '../' + path + (path && !path.endsWith('/') ? '' : indexFile) + '?lang=' + lang + suffix;
  const docs = 'https://github.com/Mr-Shakos/SafeHouse/blob/slyforge-studio-1.1.0/downloads/slyforge-sdk/';
  const sdk = hash => site('sdk/', '#' + hash);
  const apiLink = [sdk('api'), t('Game API', 'Spel-API')];
  const manual = [docs + 'Studio.md', t('Illustrated 1.1.0 manual', 'Handleiding 1.1.0 met beelden')];
  const samples = [site('', '#mods'), t('Sample projects', 'Voorbeeldprojecten')];
  const start = [site('', '#download'), t('Get stable Studio 1.1.0', 'Stabiele Studio 1.1.0 downloaden')];
  const preview = [site('', '#studio-120'), t('What’s new in Studio 1.2.0', 'Nieuw in Studio 1.2.0')];
  const online = [site('lab/', '&preset=balanced&sample=studio-v2'), t('Open the online editor','Open de online editor')];
  const versions = {release:t('Studio 1.1.0 · stable','Studio 1.1.0 · stabiel'), preview:t('Studio 1.2.0 · in development','Studio 1.2.0 · in ontwikkeling'), game:'SafeHouse', both:t('Both versions','Beide versies')};
  const text = s => s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\[(.+?)\]/g, '<code>$1</code>');
  const p = s => '<p>' + text(s) + '</p>';
  const h = s => '<h2>' + s + '</h2>';
  const steps = (...items) => '<ol>' + items.map(s => '<li>' + text(s) + '</li>').join('') + '</ol>';
  const note = (title, body) => '<div class="note"><strong>' + title + '</strong>' + p(body) + '</div>';
  const check = s => note(t('Check your work','Controleer je resultaat'), s);
  const details = (title, body) => '<details><summary>' + title + '</summary>' + body + '</details>';
  const links = (...pairs) => '<div class="links">' + pairs.map(([href, label]) => '<a href="' + href + '">' + label + '<span aria-hidden="true"> ' + (href.startsWith('#') ? '→' : '↗') + '</span></a>').join('') + '</div>';
  const table = (head, rows, css = '') => '<table' + (css ? ' class="' + css + '"' : '') + '><thead><tr>' + head.map(s => '<th scope="col">' + s + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map(row => '<tr>' + row.map((s,i) => i ? '<td>' + text(s) + '</td>' : '<th scope="row">' + text(s) + '</th>').join('') + '</tr>').join('') + '</tbody></table>';
  const content = [];
  const chapter = (id, version, title, lead, tags, html) => content.push({id, version, label:versions[version], title, lead, tags, html});

  chapter('start','both', t('Your first project','Je eerste project'),
    t('Open a working mod, change one setting and test your copy. You need Studio for editing, SafeHouse for playing and game data from your own disc.',
      'Open een werkende mod, wijzig één instelling en test je eigen kopie. Je gebruikt Studio om te bewerken, SafeHouse om te spelen en de spelgegevens van je eigen disc.'),
    'setup install installeren zip 1.0.0 windows .net slyn pal usa 1.2.0 1.1.0',
    p(t('**Studio 1.2.0 is in development.** Explore the no-code tools in the guide or try Shader Studio online. The installation steps below use the stable Windows release.',
      '**Studio 1.2.0 is in ontwikkeling.** Ontdek in de gids hoe je zonder code werkt of probeer Shader Studio online. De installatie hieronder geldt voor de stabiele Windows-versie.')) +
    links(preview, ['#assistant',t('Try the AI assistant','Probeer de AI-assistent')], online, ['#shaders', t('Shader setup by version','Shaders instellen per versie')]) +
    '<div class="routes">' +
      '<a href="#advanced"><small>' + versions.release + '</small><strong>' + t('Write a HUD message','Schrijf een HUD-bericht') + ' →</strong></a>' +
      '<a href="#easy"><small>' + versions.preview + '</small><strong>' + t('Build without code','Bouw zonder code') + ' →</strong></a></div>' +
    h(t('Connect Studio 1.1.0 to your game','Koppel Studio 1.1.0 aan je spel')) +
    steps(
      t('On Windows x64, extract the **entire** Studio 1.1.0 ZIP. Keep [Setup.exe], [Payload] and [Source] together in [SlyForge]. A clean install works without 1.0.0.',
        'Pak op Windows x64 de **volledige** ZIP van Studio 1.1.0 uit. Houd [Setup.exe], [Payload] en [Source] samen in [SlyForge]. Je kunt meteen met 1.1.0 beginnen, ook zonder 1.0.0.'),
      t('Run [Setup.exe] and choose **Install** or **Update**. If prompted, install the included .NET 9 Desktop x64 runtime. Keep your work outside the installation folder.',
        'Open [Setup.exe] en kies **Install** of **Update**. Installeer op verzoek de meegeleverde .NET 9 Desktop x64. Bewaar je werk buiten de installatiemap.'),
      t('In **Start → Game data**, select PAL (SCES-53409) or USA (SCUS-97464). If the list is empty, choose the extracted folder containing [extraction_manifest.json]. Set the editor language under **Settings → Language**.',
        'Kies bij **Start → Gamegegevens** PAL (SCES-53409) of USA (SCUS-97464). Is de lijst leeg? Kies de uitgepakte map met [extraction_manifest.json]. De taal van de editor kies je bij **Instellingen → Taal**.')) +
    h(t('Open an editable sample','Open een bewerkbaar voorbeeld')) +
    steps(
      t('Copy the complete [Samples/astra-jetpack-pro] folder to your projects. Open [Astra Jetpack Pro.slyn] in the copy. Keep the adjacent models, source and headers.',
        'Kopieer de hele map [Samples/astra-jetpack-pro] naar je projecten. Open [Astra Jetpack Pro.slyn] in de kopie. Houd de modellen, bronbestanden en headers erbij.'),
      t('In **Model Studio**, select a nozzle, play **Boost** and scrub the timeline. Change one part on your copy, choose **Save jetpack** and save the project.',
        'Selecteer in **Model Studio** een straalpijp. Speel **Boost** af en sleep over de tijdlijn. Wijzig één onderdeel in je kopie, kies **Save jetpack** en bewaar het project.'),
      t('Choose **Test World** and review the test permissions. Hold [F] on the default keyboard layout or [L1] on a controller. Release to cool down and land to refill.',
        'Kies **Testwereld** en controleer de testrechten. Houd [F] op de standaardtoetsenindeling of [L1] op de controller ingedrukt. Laat los om af te koelen en land om bij te vullen.')) +
    check(t('Reopen the copy. Does the nozzle still look right during Boost? An editable project ends in [.slyn]. Players install the exported [.sly3mod].',
      'Open de kopie opnieuw. Ziet de straalpijp er tijdens Boost nog goed uit? Een bewerkbaar project eindigt op [.slyn]. Spelers installeren de geëxporteerde [.sly3mod].')) +
    note(versions.preview, t('Logic Studio, Campaign Studio and the v2 shader workflow below use development builds. A 1.1.0 installation can follow the HUD, level, model and v1 shader lessons.',
      'Logic Studio, Campaign Studio en de v2-shaderlessen gebruiken ontwikkelversies. Met 1.1.0 kun je de lessen over HUD, levels, modellen en v1-shaders volgen.')) +
    links(start, manual, samples));

  chapter('assistant','preview',t('AI assistant in Studio','AI-assistent in Studio'),
    t('Make a beacon award points and update your HUD. Try the local example, then ask for your own variation.',
      'Laat een baken punten geven en je score tonen. Probeer het lokale voorbeeld en vraag daarna je eigen variant.'),
    'ai assistant ai-assistent chatgpt account abonnement codex claude code mcp control studio bedienen lokale demo baken beacon score hud sdk',
    p(t('In **Studio 1.2.0 Dev**, choose **Tools → AI assistant…** or click **AI** at the bottom right. Studio 1.1.0 lacks this feature.',
      'Kies in **Studio 1.2.0 Dev** voor **Tools → AI-assistent…** of klik rechtsonder op **AI**. In Studio 1.1.0 ontbreekt deze functie.')) +
    h(t('Try the beacon without an account','Probeer het baken zonder account')) +
    steps(
      t('In the main window choose **Control Studio · editors and controls**. Click **Local demo → Play example**. This built-in example sends no data.',
        'Kies vanuit het hoofdvenster **Studio bedienen · editors en knoppen**. Klik op **Lokale demo → Voorbeeld afspelen**. Dit vaste voorbeeld verstuurt geen gegevens.'),
      t('Review the Logic Studio steps. [EnterRadius] triggers [AddVariable] (+10 to [score]), then [Rotate] (45°). Both the HUD label and bar use [{score}].',
        'Controleer de stappen voor Logic Studio. [EnterRadius] activeert [AddVariable] (+10 bij [score]) en daarna [Rotate] (45°). De HUD-tekst en de balk gebruiken [{score}].'),
      t('Choose **Discard** or **Run in Studio**. Use **Pause** and **Resume** between steps. **Stop** cancels remaining steps and keeps earlier edits.',
        'Kies **Verwerpen** of **Uitvoeren in Studio**. Tussen stappen kun je **Pauzeren** en **Hervatten**. **Stoppen** annuleert de resterende stappen. Eerdere wijzigingen blijven staan.')) +
    check(t('Save a copy. With PAL or USA selected, press [F5] and review permissions. Leave the 375 cm radius and return. Your score should rise by 10. The HUD preview uses 65 as a sample value.',
      'Bewaar een kopie. Kies PAL of USA, druk op [F5] en controleer de rechten. Verlaat de straal van 375 cm en keer terug. Je score hoort met 10 te stijgen. De HUD-preview toont voorbeeldwaarde 65.')) +
    links(['#nodes/EnterRadius',t('Inspect EnterRadius','Bekijk EnterRadius')],['#play',t('Test with F5','Test met F5')]) +
    h(t('Choose a target','Kies waar je aan werkt')) +
    table([t('Target','Keuze'),t('Example request','Voorbeeldopdracht')],[
      [t('Current project','Geopend project'),t('“Find the permission for [sly_camera_get_state] and cite the SDK source.”','“Zoek het vereiste recht voor [sly_camera_get_state] en vermeld de SDK-bron.”')],
      [t('New level','Nieuw level'),t('“Build an island with a southern spawn and one guard on patrol.”','“Maak een eiland met een startpunt in het zuiden en één patrouillerende bewaker.”')],
      [t('New model','Nieuw model'),t('“Build an editable wooden crate with two metal bands.”','“Bouw een bewerkbare houten kist met twee metalen banden.”')],
      [t('New shader project','Nieuw shaderproject'),t('“Soften the bloom and increase contrast slightly.”','“Verminder de gloed en verhoog het contrast een beetje.”')],
      [t('Control Studio','Studio bedienen'),t('“In Logic Studio, change the beacon reward to 5 points per visit.”','“Verander in Logic Studio de beloning bij het baken naar 5 punten per bezoek.”')]
    ],'assistant-targets') +
    p(t('Studio checks a draft before review. It can round a single shader intensity to the nearest 5%. If ChatGPT returns an invalid draft, Studio may send the same request and one correction hint for a second attempt. A changed project, cancellation or another validation error stops the attempt. You still decide what to apply.',
        'Studio controleert het voorstel en kan één shadersterkte afronden op de dichtstbijzijnde stap van 5%. Bij een ongeldig voorstel kan Studio dezelfde opdracht met een correctie naar ChatGPT sturen. Na één nieuwe poging, een projectwijziging of annulering stopt het herstel. Jij bepaalt welke wijzigingen je toepast.')) +
    p(t('Review the preview. With **Apply changes** you edit the open project. With **Create project…** you choose a new folder. Select files yourself and check each test, export and SafeHouse import separately.',
      'Controleer de preview. Met **Alles toepassen** bewerk je het geopende project. Bij **Project maken…** kies je een nieuwe map. Kies zelf bestanden en controleer elke test, export en import in SafeHouse afzonderlijk.')) +
    h(t('ChatGPT and shared data','ChatGPT en gedeelde gegevens')) +
    p(t('Select **ChatGPT → Continue with ChatGPT**. Choose your account in the browser. Review **Allow plan access** if prompted. Check usage under **Manage usage**.',
      'Kies **ChatGPT → Doorgaan met ChatGPT**. Selecteer je account in de browser. Controleer zo nodig de toestemming bij **Abonnement koppelen**. Bekijk je verbruik via **Gebruik beheren**.')) +
    p(t('Check **Shared data** before **Request proposal** ([Ctrl+Enter]). OpenAI receives your request, up to three recent exchanges, SDK excerpts and the displayed project context. This can include the entire level map and patrols. Omit private details and credentials.',
      'Controleer **Gedeelde info** vóór **Voorstel vragen** ([Ctrl+Enter]). OpenAI ontvangt je opdracht, maximaal drie recente gespreksbeurten, SDK-fragmenten en de getoonde projectcontext. Die kan de hele levelkaart en patrouilleroutes bevatten. Laat privégegevens en aanmeldgegevens weg.')) +
    h(t('Codex or Claude Code via MCP','Codex of Claude Code via MCP')) +
    p(t('Choose a target, then **Connect apps → Create temporary connection**. Use the configuration in your app or run the PowerShell command in a trusted, empty folder. Studio cannot verify the app name. Only **Allow** a request you initiated. Finish with **Stop connection**.',
      'Kies je doel en daarna **Apps koppelen → Tijdelijke koppeling maken**. Gebruik de configuratie in je app of voer de PowerShell-opdracht uit in een vertrouwde, lege map. Studio verifieert de appnaam niet. Kies alleen **Toestaan** voor een eigen aanvraag. Sluit af met **Koppeling stoppen**.')) +
    details(t('Which MCP tools can the app use?','Welke MCP-functies kan de app gebruiken?'),
      p(t('Search the built-in SDK reference for [camera FOV] with [search_sdk]. Open [api:guest:camera::setFov] with [read_sdk]. Use a numeric [next] as the following [offset].',
        'Zoek met [search_sdk] in het ingebouwde SDK-naslagwerk naar [camera FOV]. Open [api:guest:camera::setFov] met [read_sdk]. Gebruik een getal bij [next] als volgende [offset].')) +
      p(t('[list_editors] shows supported actions. Request [get_context] for the current revision. In Control Studio, [list_controls] shows visible controls and [get_logic] reads the active Logic graph.',
        '[list_editors] toont de ondersteunde acties. Vraag met [get_context] de huidige revisie op. Bij Studio bedienen toont [list_controls] de zichtbare bediening en [get_logic] het actieve Logic-schema.')) +
      p(t('In Studio 1.2 Dev, [get_rig] reads the open clip, joints and tracks. [validate_plan] checks a proposal without applying it. In Control Studio, open a C++ project in the main window and call [get_context] before [get_level_budget]. It reports saved level sizes, regional counts and pending edits. With both editions linked, ask the assistant to review a [v_ext] lamp move. The [level.reviewTransfer] action opens a local confirmation for one listed move. Review the direction before accepting. Build the project to validate the contents.',
        'In Studio 1.2 Dev leest [get_rig] de geopende clip, gewrichten en sporen. [validate_plan] controleert een voorstel zonder het toe te passen. Open in Studio bedienen een C++-project in het hoofdvenster en gebruik [get_context] voor [get_level_budget]. Je ziet de opgeslagen levelgroottes, aantallen per regio en of er nog wijzigingen openstaan. Met beide edities gekoppeld kun je de assistent vragen een verplaatste lantaarn in [v_ext] over te nemen. De actie [level.reviewTransfer] opent een bevestiging voor één van de aangeboden verplaatsingen. Controleer de richting voor je bevestigt. Bouw de mod om de inhoud te controleren.')) +
      p(t('Submit edits with [plan_changes] or a Control Studio sequence with [propose_steps]. You approve in Studio. [proposal_status] tracks review. [get_activity] counts steps sent to the editor. Verify the outcome there.',
        'Met [plan_changes] stelt de app wijzigingen voor en met [propose_steps] een reeks voor Studio bedienen. Jij beslist in Studio. [proposal_status] volgt de beoordeling. [get_activity] telt de stappen die naar de editor zijn gestuurd. Controleer daar het resultaat.'))) +
    links(['#easy',t('Build the beacon by hand','Maak het baken zelf')],['#export',t('Review permissions','Controleer de rechten')]));

  chapter('easy','preview', t('Make a beacon without code','Maak een baken zonder code'),
    t('Start with an empty project. Show a message when a player enters the circle, then let them walk out and try again.',
      'Begin met een leeg project. Toon een bericht zodra de speler de cirkel binnenloopt. Laat de speler er weer uit lopen en probeer het opnieuw.'),
    'easy eenvoudig no code trigger logic studio beacon baken radius straal project',
    note('Logic Studio',t('You need a preview with **Start → No-code mod**. In the 1.1.0 release, try the HUD form in the code chapter. The Advanced template picker there serves a different purpose.',
      'Je hebt een preview met **Start → Mod zonder code** nodig. Probeer in 1.1.0 het HUD-formulier in het hoofdstuk over code. De uitgebreide sjabloonkeuze van 1.1.0 heeft een andere functie.')) +
    h(t('Build the trigger','Maak de trigger')) +
    steps(
      t('Open **Start → No-code mod** and stay in **Easy**. In **Project settings**, enter a name and author. Click **+ Beacon** in the left column.',
        'Kies **Start → Mod zonder code** en blijf in **Eenvoudig**. Vul bij **Projectinstellingen** een modnaam en maker in. Klik links op **+ Baken**.'),
      t('Select the placement. In the right column, set [X = 0], [Y = 500] and [Height Z = 0]. The player starts at the grid origin. Positions are in centimetres.',
        'Selecteer de plaatsing. Stel rechts [X = 0], [Y = 500] en [Hoogte Z = 0] in. De speler start op de oorsprong van het raster. Alle posities zijn in centimeters.'),
      t('Under **When the player approaches**, choose **+ Show message**. Set **Radius** to [150] and type [Beacon found!]. Use up to 48 printable ASCII characters.',
        'Kies onder **Als de speler nadert** de optie **+ Bericht tonen**. Zet **Straal** op [150] en vul [Baken gevonden!] in. Gebruik maximaal 48 afdrukbare ASCII-tekens.'),
      t('Choose **Validate**, save with [Ctrl+S] and run [F5]. Approve the temporary permissions if they match. Walk toward the beacon in Test World.',
        'Kies **Controleren**, bewaar met [Ctrl+S] en druk op [F5]. Geef de tijdelijke rechten als die passen. Loop in de Testwereld naar het baken.')) +
    '<div data-practice></div>' +
    check(t('A visit should show one message. Walk all the way out and back in. The separate **Try example** project starts inside a larger circle and already includes a rotation.',
      'Je krijgt één bericht per bezoek. Loop helemaal naar buiten en weer terug. Bij **Probeer voorbeeld** begin je in een grotere cirkel en is het draaien al toegevoegd.')) +
    links(['#logic',t('Add a turn after the message','Voeg een draai toe na het bericht')],['#advanced',t('HUD in 1.1.0','HUD in 1.1.0')],['#play','F5']));

  chapter('model','both',t('Bring your own model','Gebruik je eigen model'),
    t('Make a small marker that is easy to recognise from every side. A coloured cylinder with an offset box makes its rotation visible.',
      'Maak een klein herkenningspunt dat je van alle kanten herkent. Met een blokje op de rand van een gekleurde cilinder zie je meteen welke kant hij op draait.'),
    'model builder modelbouwer blender asset mesh uv texture png glb import gltf meter',
    h(t('Build it in the local preview','Bouwen in de lokale preview')) +
    steps(
      t('Open **Model Builder…** in Logic Studio. The first model starts empty. Add a cylinder and an off-centre box. Set the dimensions in metres. Try a height of [1 m].',
        'Kies in Logic Studio **Model bouwen…**. Het model begint leeg. Voeg een cilinder toe en een blokje naast het midden. Stel de maten in meters in. Probeer een hoogte van [1 m].'),
      t('Frame the model, orbit around it and check the bottom and pivot. Change a dimension, undo it with [Ctrl+Z] and redo with [Ctrl+Y]. Choose **Add to Logic**.',
        'Breng het model in beeld, draai eromheen en controleer de onderkant en het draaipunt. Verander een maat, herstel met [Ctrl+Z] en herhaal met [Ctrl+Y]. Kies **Toevoegen aan Logica**.'),
      t('For an existing model, choose **Import GLB…** instead. Export a static glTF 2.0 binary from Blender with triangles and embedded data. Remove animation, skinning, external files and required extensions for this placement.',
        'Heb je al een model? Kies **Eigen GLB…**. Exporteer in Blender als statisch binair glTF 2.0-bestand met driehoeken en ingesloten gegevens. Laat voor deze plaatsing animatie, skelet, externe bestanden en verplichte extensies weg.')) +
    note(t('Logic Studio limits','Grenzen in Logic Studio'),t('Allow up to 1 MiB per GLB and 8 MiB across models. Reused geometry saves file space. Each placement still counts toward the scene limits of 1,024 parts, 262,144 vertices and 131,072 triangles.',
      'Houd maximaal 1 MiB per GLB en samen 8 MiB aan. Hergebruik bespaart bestandsruimte. Elke plaatsing telt wel mee voor de scènegrenzen van 1.024 onderdelen, 262.144 hoekpunten en 131.072 driehoeken.')) +
    h(t('Materials in a regular Studio project','Materialen in een gewoon Studio-project')) +
    steps(
      t('In **Assets → Models**, select a model. Expand **Material and UV**, pick a material and enable **UV overlay**. Check where the faces land on your image.',
        'Selecteer bij **Assets → Modellen** een model. Open **Materiaal en UV**, kies een materiaal en toon de UV-lijnen. Controleer waar de vlakken op de afbeelding vallen.'),
      t('Use **Replace PNG…** for the selected material. Check every part that shares it. Save a separate GLB or add the model to your project, then save the project.',
        'Gebruik **PNG vervangen…** op het gekozen materiaal. Controleer alle onderdelen die dat materiaal delen. Bewaar een aparte GLB of voeg het model aan je project toe en sla het project op.')) +
    check(t('Reopen your project and inspect both sides. A model in the regular project library needs a gameplay binding to appear in the game. Logic Studio supplies that binding for supported static placements.',
      'Open je project opnieuw en bekijk beide kanten. Een model in de gewone projectbibliotheek heeft een spelkoppeling nodig om in beeld te komen. Logic Studio maakt die koppeling voor ondersteunde statische plaatsingen.')) +
    links([sdk('h/sly/assets.h'),'sly/assets.h'], [docs+'guide/Models.md',t('Model guide','Modelgids')], ['#animation',t('Rigged models','Modellen met een skelet')]));

  chapter('scene','preview', t('Place objects in 3D','Plaats objecten in 3D'),
    t('Give two copies of a model separate positions. Keep the beacon where it is and try moving a second object.',
      'Geef twee exemplaren van een model elk hun eigen plek. Laat het baken staan en probeer een tweede object te verplaatsen.'),
    'hoe plaatsen gizmo slepen drag drop scenes scene snappen shift controls keyboard toetsenbord',
    h(t('Position and inspect','Plaatsen en bekijken')) +
    steps(
      t('In **Logic Studio → 3D**, drag a shape from the left onto the ground. Select it in **In this scene**. Right-drag to turn the camera. Use **Fit** or [F] if you lose sight of it.',
        'Sleep in **Logic Studio → 3D** een vorm van links naar de grond. Selecteer de vorm bij **In de scène**. Draai de camera met de rechtermuisknop. Kies **Overzicht** of [F] om alles weer in beeld te brengen.'),
      t('Drag the floor handle to move freely. Use X and Y to isolate one axis, Z for height and R for yaw. **Snap** uses 25 cm and 15° steps. Hold [Shift] for fine adjustments or [Esc] to cancel the gesture.',
        'Sleep de vloergreep om vrij te bewegen. X en Y beperken de beweging tot één as, Z regelt de hoogte en R draait het object. **Raster** werkt per 25 cm en 15°. Houd [Shift] vast voor fijnere stappen of druk op [Esc] om te annuleren.'),
      t('Press [Ctrl+D] to duplicate the placement. Move only the copy. In **Top view**, check the distance to the player. Arrow keys move the selection. [Page Up] and [Page Down] adjust its height.',
        'Dupliceer de plaatsing met [Ctrl+D]. Verplaats alleen de kopie. Controleer bij **Van boven** de afstand tot de speler. Gebruik de pijltjes voor de positie en [Page Up] en [Page Down] voor de hoogte.')) +
    note(t('Placement versus model','Plaatsing en model'),t('The two placements share geometry and keep their own transforms. A placed model is visual. A trigger checks distance in 3D. Neither creates collision, a vehicle controller or a guard patrol.',
      'De twee plaatsingen delen de geometrie maar hebben elk hun eigen positie en draaiing. Een geplaatst model is zichtbaar. Een trigger meet afstand in 3D. Voor botsingen, voertuigbesturing of patrouilles is extra spelgedrag nodig.')) +
    check(t('Change the height of the duplicate. Undo and redo the change. The first object should stay put. Select the intended object again before adding its action.',
      'Verander de hoogte van de kopie. Maak de aanpassing ongedaan en voer ze opnieuw uit. Het eerste object moet blijven staan. Selecteer het juiste object opnieuw voordat je de actie toevoegt.')) +
    links(['#logic',t('Connect actions','Acties verbinden')],['#levels',t('Place a guard','Plaats een bewaker')]));

  chapter('logic','preview', t('Connect nodes and triggers','Verbind knopen en triggers'),
    t('Continue with the beacon. Easy and Advanced edit the same graph. Opening the graph reveals the event and action you already made.',
      'Ga verder met het baken. Eenvoudig en Uitgebreid werken op hetzelfde schema. Als je het opent, zie je de gebeurtenis en actie die je eerder maakte.'),
    'graph node nodes logic blueprint logica voorwaarde condition event action kleuren links ctrl z',
    '<div class="flow">' + t('Enter area|Show message|Rotate','Gebied betreden|Bericht tonen|Draaien').split('|').map(s=>'<span>'+s+'</span>').join('<i aria-hidden="true">→</i>') + '</div>' +
    steps(
      t('Select the beacon, choose **Edit in Logic** and switch to **Advanced**. If the **Rotate** node already exists in your example, select it. Otherwise add it from **Motion**.',
        'Selecteer het baken, kies **Open in Logica** en schakel naar **Uitgebreid**. Selecteer de knoop **Draaien** als die al in je voorbeeld staat. Voeg hem anders toe bij beweging.'),
      t('Drag the **Next** output of **Show message** to **In** on **Rotate**. You can also click both ports. Set **Target object** to your beacon, **Turn** to [45°] and **Duration** to [1 s].',
        'Sleep de uitgang **Daarna** van **Bericht tonen** naar **In** van **Draaien**. Je kunt ook beide poorten aanklikken. Kies het baken als **Doelobject**. Stel **Draaiing** in op [45°] en **Duur** op [1 s].'),
      t('Click a wire to disconnect it. Use [Esc] to cancel a connection, [Ctrl+Z] to undo a change and [Ctrl+Y] to redo. Press [F] to fit the whole graph. Zoom with [Ctrl] and the mouse wheel.',
        'Klik op een lijn om die los te maken. Annuleer een verbinding met [Esc], herstel een wijziging met [Ctrl+Z] en herhaal met [Ctrl+Y]. Toon het hele schema met [F]. Zoom met [Ctrl] en het muiswiel.')) +
    h(t('Add a second event','Voeg een tweede gebeurtenis toe')) +
    p(t('Try a separate [L1] action that gives different feedback near and far from the beacon. Leave the first chain connected.',
      'Probeer een aparte [L1]-actie die dichtbij en ver van het baken een ander bericht toont. Laat de eerste reeks verbonden.')) +
    table([t('Port','Poort'),t('Connection','Verbinding')],[
      [t('Flow','Volgorde'),t('Connect **On L1 press** to **Branch**. Connect **True** and **False** to separate **Show message** nodes with [Close!] and [Too far!].',
        'Verbind **L1 ingedrukt** met **Als … dan**. Verbind **Ja** en **Nee** elk met een aparte knoop **Bericht tonen** met [Dichtbij!] en [Te ver!].')],
      [t('Boolean','Ja of nee'),t('Add **In range** with a radius of [150 cm]. Connect its result to **Condition** on the branch.',
        'Voeg **Binnen bereik** toe met een straal van [150 cm]. Verbind de uitkomst met **Voorwaarde** op de vertakking.')],
      ['<span class="blue">●</span> Object',t('Pick the beacon as the target of **In range**, or clear the direct target and wire in an **Object** node that refers to the beacon.',
        'Kies het baken als doel van **Binnen bereik**, of wis dat doel en verbind een **Object**-knoop die naar het baken verwijst.')]
    ]) +
    check(t('Choose **Validate**. Click the reported node to locate a missing target, an unused node or a cycle. Test L1 on both sides of the boundary. Earlier previews allow 64 nodes and 128 wires. The expanded palette raises these limits.',
      'Kies **Controleren**. Klik op een gemelde knoop om een ontbrekend doel, een losse knoop of een lus te vinden. Test L1 aan beide kanten van de grens. Eerdere previews laten 64 knopen en 128 verbindingen toe. Het nieuwe palet verhoogt die grenzen.')) +
    links(['#triggers',t('Create an alarm','Maak een alarm')],['#nodes',t('Add a score counter','Voeg een scoreteller toe')],['#easy',t('Try the radius exercise','Oefen met de straal')],['#export',t('Check permissions','Controleer de rechten')]));

  chapter('nodes','preview',t('Nodes, variables and HUD','Knopen, variabelen en HUD'),
    t('Browse 127 node types in 11 groups. Search in English or Dutch, open a node to share its link, then try the alarm or score example.',
      'Bekijk 127 knooptypen in 11 groepen. Zoek in het Nederlands of Engels, open een knoop om de link te delen en probeer het alarm of de scoreteller.'),
    'nodes graph types geheugen score gamepad controller knop timer hud voertuig vehicle variable memory alarm intellisense player events speler triggers F7 ctrl+space ctrl+spatie',
    links(['#triggers',t('Alarm and IntelliSense','Alarm en IntelliSense')],['#nodes/SupportsEvents',t('Check game support','Controleer spelondersteuning')]) +
    '<div data-catalog></div>' +
    note(t('Development preview','Ontwikkelversie'),t('This catalogue describes the development source. Studio 1.1.0 and v17c lack the new game events. The graph accepts 16 placements, 128 nodes and 384 wires.',
      'Deze lijst beschrijft de ontwikkelcode. Studio 1.1.0 en v17c missen de nieuwe spelgebeurtenissen. Een schema kan 16 plaatsingen, 128 knopen en 384 verbindingen bevatten.')) +
    h(t('Read the ports','Lees de poorten')) +
    p(t('In the editor press [Ctrl+F] to find a node in either language. [Enter] adds the first match. [Esc] clears the filters. The coloured header identifies the group. Edit values on the node or in the inspector. Connecting a wire to a numeric input replaces the local value.',
      'Zoek in de editor met [Ctrl+F] naar een knoop in een van beide talen. Met [Enter] voeg je het eerste resultaat toe. [Esc] wist de filters. De gekleurde kop toont de groep. Bewerk waarden op de knoop of in de inspector. Een verbinding naar een getalingang vervangt het ingevulde getal.')) +
    '<div class="key"><span>▶ '+t('Flow','Volgorde')+'</span><span class="blue">● Object</span><span class="coral">● '+t('Boolean','Ja of nee')+'</span><span class="lime">● '+t('Number','Getal')+'</span></div>' +
    '<section id="triggers" aria-labelledby="triggers-title"><h2 id="triggers-title">'+t('Send an alarm within one mod','Verstuur een alarm binnen één mod')+'</h2>' +
    p(t('In the new preview, **Player** contains events such as **Jump**, **Land** and **Touch water**. **Triggers** lets you react to a change or send a named signal. Studio 1.1.0 and v17c lack the new events. Use the updated test runtime for player events.',
      'In de nieuwe preview staan onder **Speler** gebeurtenissen zoals **Springen**, **Landen** en **Water raken**. Met **Triggers** reageer je op een verandering of stuur je een signaal met een naam. Studio 1.1.0 en v17c missen de nieuwe gebeurtenissen. Gebruik voor spelergebeurtenissen de bijgewerkte testversie van het spel.')) +
    steps(
      t('In **Logic**, connect **On L1 press → Send trigger**. Enter [alarm] as the trigger name. Use 1–24 lowercase letters, digits or underscores. Start with a letter and avoid double underscores.',
        'Verbind in **Logica** de knopen **L1 ingedrukt → Trigger versturen**. Geef de trigger de naam [alarm]. Gebruik 1–24 kleine letters, cijfers of liggende streepjes. Begin met een letter en vermijd dubbele liggende streepjes.'),
      t('In the same graph, add **Custom trigger** named [alarm]. Connect it to **Show message** with [Alarm!]. Add a second **Custom trigger** named [alarm] and connect it to **Add to variable** with [score] and [1]. Use one receiver for each action chain.',
        'Voeg in hetzelfde schema **Eigen trigger** met de naam [alarm] toe. Verbind die met **Bericht tonen** en vul [Alarm!] in. Voeg een tweede **Eigen trigger** met de naam [alarm] toe. Koppel die aan **Variabele verhogen** met [score] en [1]. Gebruik één ontvanger per actiereeks.'),
      t('Choose **Validate**. The matching names connect the sender to both receivers. The sender continues its own chain. Each event can have one repeat waiting. Do not send [alarm] back from either receiver. Validation rejects direct and indirect cycles.',
        'Kies **Controleren**. De gelijke namen koppelen de zender aan beide ontvangers. De zender vervolgt zijn eigen reeks. Per gebeurtenis kan één herhaling wachten. Stuur vanuit de ontvangers geen [alarm] terug. De controle weigert directe en indirecte lussen.')) +
    p(t('To use a jump instead of L1, connect **Jump** to the sender. Check **Game triggers available** for the active player before relying on this event. Keep the L1 version as an alternative. **Touch water** reports first contact. **Drown** requires the game to accept a drowning reaction.',
      'Wil je het alarm bij een sprong laten afgaan? Verbind **Springen** met de zender. Controleer met **Speltriggers beschikbaar** of de actieve speler de gebeurtenis doorgeeft. Bewaar de L1-versie als alternatief. **Water raken** reageert op het eerste contact. **Verdrinken** vereist dat het spel de verdrinkreactie accepteert.')) +
    links(['#nodes/SendSignal',t('Send trigger','Trigger versturen')],['#nodes/OnSignal',t('Custom trigger','Eigen trigger')],['#nodes/SupportsEvents',t('Game triggers available','Speltriggers beschikbaar')]) +
    h(t('Find the generated C++ with IntelliSense','Vind de gegenereerde C++ met IntelliSense')) +
    steps(
      t('Select the sender and press [F7], or right-click and choose **View node C++…**. In the editable draft, place the caret just after [trigger_] in [trigger_alarm()]. Press [Ctrl+Space] to list matching triggers and player flags generated by this graph. Clear any selection and stay outside comments and strings.',
        'Selecteer de zender en druk op [F7] of rechtsklik en kies **C++ van deze knoop…**. Zet in het bewerkbare concept de cursor in [trigger_alarm()] vlak na [trigger_]. Druk op [Ctrl+Spatie] voor passende projecttriggers en spelerstatussen uit dit schema. Hef selecties op en blijf buiten opmerkingen en tekst tussen aanhalingstekens.'),
      t('Open **Show message** with [F7]. In the C++ draft, replace the entire quoted message in [hud::message] with ["Alarm 2!"]. Choose **Apply to nodes** with [Ctrl+Enter]. Check the message in the graph. Only supported edits such as numbers and message text can go back into nodes. Save other C++ separately with **Save .cpp…**.',
        'Open **Bericht tonen** met [F7]. Vervang in de C++-code de hele tekst tussen de aanhalingstekens van [hud::message] door [Alarm 2!]. Laat de aanhalingstekens staan. Kies **Naar knopen** met [Ctrl+Enter]. Controleer de tekst in het schema. Alleen ondersteunde wijzigingen zoals getallen en berichttekst kunnen terug naar knopen. Gebruik **Bewaar .cpp…** voor andere C++-code.')) +
    '</section>' +
    h(t('Award 25 points per visit','Geef 25 punten per bezoek')) +
    steps(
      t('In the beacon graph disconnect **Enter area → Show message**. Insert **Add to variable** between them. Name the variable [score] and set **Amount** to [25]. All variables start at zero in each world.',
        'Maak in het bakenschema **Gebied betreden → Bericht tonen** los. Plaats **Variabele verhogen** ertussen. Noem de variabele [score] en stel **Erbij** in op [25]. Alle variabelen beginnen per wereld op nul.'),
      t('Connect **Rotate → Branch**. Add **Read variable** for [score]. Connect its numeric output to A of **Equal**, set B to [100] and wire the Boolean result to **Condition**. Connect **True** to another **Show message** with [100 points!].',
        'Verbind **Draaien → Als … dan**. Voeg **Variabele lezen** toe voor [score]. Verbind het getal met A van **Gelijk aan**, zet B op [100] en verbind de uitkomst met **Voorwaarde**. Koppel **Ja** aan een nieuw **Bericht tonen** met [100 punten!].'),
      t('Open **HUD…**. Put [Score {score}] in a label. Select the bar and enable **Follow score**. The preview slider only simulates the bar. **Apply HUD**, save the graph and test it. Each [{score}] reserves ten of the 47 label characters.',
        'Open **HUD…**. Typ [Score {score}] in een label. Selecteer de balk en kies **Volg score**. De schuif toont een voorbeeld van de balk. Kies **HUD toepassen**, bewaar het schema en test. Elke [{score}] gebruikt tien van de 47 beschikbare labeltekens.')) +
    '<div data-counter></div>' +
    check(t('Leave and re-enter four times. Expect 25, 50, 75 and 100. On the fifth visit the label can reach 125 while the bar stays full. Start a new world to test the reset. A button on this HUD shows the control. Input nodes handle the action.',
      'Ga vier keer het gebied in en uit. Verwacht 25, 50, 75 en 100. Bij het vijfde bezoek kan het label 125 tonen terwijl de balk vol blijft. Start een nieuwe wereld om de reset te testen. Een HUD-knop toont de bediening. Invoerknopen voeren de actie uit.')) +
    details(t('Use several variables','Meerdere variabelen gebruiken'),
      p(t('Use 1–24 lowercase letters, digits or underscores and start with a letter. Keep [score] for the HUD. For a second counter use [visits]. Reset it with **Set variable** set to [0]. Type the same name when reading and writing.',
        'Gebruik 1–24 kleine letters, cijfers of liggende streepjes en begin met een letter. Houd [score] voor de HUD. Gebruik bijvoorbeeld [bezoeken] als tweede teller. Zet hem met **Variabele instellen** terug op [0]. Schrijf de naam bij lezen en schrijven precies hetzelfde.'))) +
    details(t('Timers, gamepad and precise values','Timers, gamepad en exacte waarden'),
      p(t('Connect **Repeating timer** at [1 s] to **Branch**. Use **Is L1 held?** for the condition and **Rotate** for True. Test by holding and releasing L1. A one-shot timer fires once. Both timers take 0.01–3600 seconds. A **Wait** pauses one sequence for 0.01–120 seconds.',
        'Verbind **Herhaaltimer** op [1 s] met **Als … dan**. Gebruik **L1 vasthouden** als voorwaarde en **Draaien** bij Ja. Test door L1 vast te houden en los te laten. Een eenmalige timer start één keer. Beide timers gebruiken 0,01–3600 seconden. **Wachten** pauzeert één reeks 0,01–120 seconden.')) +
      p(t('A stick axis ranges from −1 to 1. Multiply by [45] and connect the result to **Turn**. For a neutral test, compare the axis to zero with **Nearly equal** and tolerance [0.1].',
        'Een stickas loopt van −1 tot 1. Vermenigvuldig met [45] en verbind de uitkomst met **Draaiing**. Vergelijk voor de ruststand de as met nul via **Bijna gelijk** met tolerantie [0,1].'))) +
    details(t('Use a model for a vehicle','Gebruik een model voor een voertuig'),
      steps(
        t('Save your Logic project. Select a standalone static model and choose **Vehicle…**. You can also use **SDK starter** or **Choose GLB…**. Select the car or truck chassis.',
          'Bewaar je Logic-project. Selecteer een zelfstandig statisch model en kies **Voertuig…**. Je kunt ook **SDK-basis** of **GLB kiezen…** gebruiken. Kies het onderstel van de auto of de kipper.'),
        t('Use **Rotate 90°** to align the body. Inspect the seat and wheels. Adjust one handling value at a time. The assembled vehicle must fit in 1 MiB.',
          'Lijn de carrosserie uit met **Draai 90°**. Controleer de zitting en wielen. Wijzig bij **Rijgedrag** één waarde per keer. Het samengestelde voertuig mag maximaal 1 MiB groot zijn.'),
        t('Choose **Create and open copy**. This opens a separate vehicle project. Connect PAL or USA, press [F5] and review permissions. In a compatible test, open the garage with [L3 + R3] and use [Triangle] to enter.',
          'Kies **Kopie maken en openen**. Er opent een apart voertuigproject. Koppel PAL of USA, druk op [F5] en controleer de rechten. Open in een geschikte proef de garage met [L3 + R3] en stap in met [Driehoek].'))) +
    links(['#logic',t('Back to the beacon','Terug naar het baken')], ['#play','F5']));

  chapter('advanced','both', t('C++, Lua and WebAssembly','C++, Lua en WebAssembly'),
    t('Use the same short message for two experiments. C++ builds a WebAssembly module. A Lua world hook runs when the selected level loads.',
      'Gebruik hetzelfde korte bericht voor twee proeven. Studio bouwt C++ om tot een WebAssembly-module. Een Lua-wereldhook wordt uitgevoerd wanneer het gekozen level laadt.'),
    'advanced uitgebreid script hud sdk c++ wasm lua source debugger code compiler api',
    h(t('C++ in Studio 1.1.0','C++ in Studio 1.1.0')) +
    steps(
      t('Press [Ctrl+N], select **C++ · WebAssembly** and name your project [MyHud]. In the local preview, use **C++ mod → First message**.',
        'Druk op [Ctrl+N], kies **C++ · WebAssembly** en noem je project [MijnHud]. Kies in de lokale preview **C++-mod → Eerste bericht**.'),
      t('Open [src/message.cpp] and replace the text between the quotes. Keep the existing function and its return statement. Inspect [src/main.cpp] to see where the message is called.',
        'Open [src/message.cpp] en vervang de tekst tussen de aanhalingstekens. Behoud de functie en de return-opdracht. Kijk in [src/main.cpp] waar het bericht wordt aangeroepen.')) +
    '<pre><code>return sly::hud::message("' + t('My first mod','Mijn eerste mod') + '");</code></pre>' +
    steps(
      t('Save and build with [Ctrl+Shift+B]. Check **Build log**. If the compiler is missing, run **Settings → Check C++ tools…**. Press [F12] on an SDK symbol to inspect its declaration.',
        'Bewaar en bouw met [Ctrl+Shift+B]. Controleer het **Buildlog**. Ontbreekt de compiler? Controleer de C++-hulpmiddelen bij **Instellingen**. Druk op [F12] op een SDK-symbool om de declaratie te zien.'),
      t('Run [F5], check the review for [hud.write] and watch the HUD at level start. Keep the text within 48 printable ASCII characters. If the line stays empty, try the mod on its own.',
        'Start met [F5], controleer [hud.write] en kijk bij de levelstart naar de HUD. Gebruik maximaal 48 afdrukbare ASCII-tekens. Probeer de mod afzonderlijk als de regel leeg blijft.')) +
    h(t('Lua from a form','Lua via een formulier')) +
    p(t('Create a separate **HUD message** project. Open **Tools → Gameplay and HUD → Create HUD message…**. Pick [v_ext], enter your message and press [F5]. Open [scripts/Runtime.lua] to see the generated hook. For a second example, choose **Scripts → Lua example · Venice Watch** in a fresh project.',
      'Maak een apart project **HUD-bericht**. Kies **Tools → Gameplay en HUD → HUD-bericht maken…**. Kies [v_ext], vul je tekst in en druk op [F5]. Bekijk de gegenereerde hook in [scripts/Runtime.lua]. Probeer in een nieuw project ook **Scripts → Lua-voorbeeld · Venice Watch**.')) +
    note(t('Source ownership','Eigen code bewaren'),t('Use a regular C++ project for hand-written changes. In Logic Studio, Advanced exposes nodes and project metadata. F5 and export regenerate the C++ from that graph.',
      'Gebruik een gewoon C++-project voor eigen broncode. In Logic Studio geeft Uitgebreid toegang tot knopen en projectgegevens. Bij F5 en export maakt Studio de C++-code opnieuw uit het schema.')) +
    links(['#triggers','Logic Studio · IntelliSense'],[sdk('api/sly_hud_set_message'),'sly_hud_set_message'],[sdk('headers'),t('All headers','Alle headers')], apiLink,[docs+'guide/Scripts.md','Lua']));

  chapter('animation','both', t('Motion and animation','Beweging en animatie'),
    t('Move an entire object, edit the keys of a rigged model or replace a bound animation. Each has a different test.',
      'Verplaats een volledig object, bewerk de sleutels van een model met een skelet of vervang een gekoppelde animatie. Voor elk gebruik je een andere proef.'),
    'motion animation rig pose skeleton blender skeleton aseG auto key clips lift loop animatie bewegen tijdlijn',
    h(t('Move a prop · local preview','Een voorwerp bewegen · lokale preview')) +
    steps(
      t('In **Logic Studio → Easy**, place a fresh box. Select **Lift and return** and try [100 cm] on Z over [1 s]. A zero duration moves the model instantly.',
        'Plaats in **Logic Studio → Eenvoudig** een nieuw blok. Kies **Omhoog en terug** en probeer [100 cm] langs Z in [1 s]. Met een duur van nul verplaatst het model zich onmiddellijk.'),
      t('Choose **Edit in Logic**. Adjust **Wait** and check **Return to start**. Leave **Fixed area** on so the trigger stays on the floor. Walk in and watch the rise, pause and return.',
        'Kies **Open in Logica**. Pas **Wachten** aan en controleer **Terug naar start**. Laat **Vast gebied** aan zodat het bereik op de vloer blijft. Loop naar binnen en bekijk het stijgen, wachten en terugkeren.')) +
    h(t('Inspect a rigged GLB','Een GLB met skelet bekijken')) +
    p(t('In a regular project, choose a model with a skeleton and clips. Open the animation editor, choose a clip and enable **Skeleton**. Scrub to a key on a weighted joint. Adjust a local transform, loop the clip and check both neighbouring poses. Save an edited GLB separately. A loose GLB needs playback code in the game.',
      'Kies in een gewoon project een model met een skelet en clips. Open de animatie-editor, kies een clip en toon het **Skelet**. Ga naar een sleutel op een gewricht dat de mesh beïnvloedt. Pas de lokale pose aan, speel de clip in een lus en bekijk beide naastliggende poses. Bewaar een aparte GLB. Voor afspelen van een losse GLB in het spel is code nodig.')) +
    h(t('Replace a linked clip · local preview','Een gekoppelde clip vervangen · lokale preview')) +
    steps(
      t('Open **Animation Studio → Game characters → All animations…**. Search by character or ASEG number. Match the edition, level and outfit. Some records are read-only.',
        'Open **Animatiestudio → Spelpersonages → Alle animaties…**. Zoek op personage of ASEG-nummer. Controleer regio, level en outfit. Sommige records kun je alleen bekijken.'),
      t('Pause and drag a joint. [R] rotates the parent when two joints are directly connected. With **Auto key** off, press [I] to record the pose. Try a range of [±200 ms] on a linear track to soften the transition.',
        'Pauzeer en sleep een gewricht. Met [R] draai je het bovenliggende gewricht als beide direct verbonden zijn. Druk met **Auto-key** uit op [I] om de pose vast te leggen. Probeer bij een lineair spoor [±200 ms] om de overgang te verzachten.'),
      t('Save the [.slyn] and export the clip with [Ctrl+E]. Check the required **Motion Overlay** version and target editions. In a supported game, trigger the original action with the mod off and on.',
        'Bewaar het [.slyn]-project en exporteer de clip met [Ctrl+E]. Controleer de vereiste versie van **Motion Overlay** en de doelregio’s. Voer de oorspronkelijke actie in een geschikt spel uit met de mod uit en aan.')) +
    check(t('Watch at normal speed. Confirm that the feet stay planted and that the transition into the next action is smooth. Preserve the clip duration and joint hierarchy.',
      'Kijk op normale snelheid. Controleer of de voeten op de grond blijven en de volgende actie vloeiend begint. Behoud de clipduur en de hiërarchie van de gewrichten.')) +
    links([sdk('h/sly/animation.h'),'sly/animation.h'],[docs+'guide/Animation.md',t('Animate a spawned object','Animeer een geplaatst object')]));

  chapter('levels','both', t('Create or edit a level','Maak of bewerk een level'),
    t('Draw a small world for an independent test, edit a placement in an existing level or link objectives in a campaign. Start each route in a separate project.',
      'Teken een kleine wereld voor een losse proef, wijzig een bestaande plaatsing of koppel doelen in een campagne. Begin elke route in een apart project.'),
    'nieuw bestaande new existing map terrain levels world guards npc route patrol campaign level designer v_ext v_canal oid blue harbor blue harbour',
    h(t('A new map in 1.1.0','Een nieuwe kaart in 1.1.0')) +
    steps(
      t('Choose **New world → Empty map** or **Water level**. Use **Draw land** to make two connected areas. Place **Spawn** on dry land. Leave space around the starting point.',
        'Kies **Nieuwe wereld → Lege kaart** of **Waterlevel**. Teken met **Land tekenen** twee verbonden vlakken. Zet het **Startpunt** op het droge en houd de plek eromheen vrij.'),
      t('Choose **NPCs and routes**. Place one guard on land. Select its dot, then click on land to add two patrol points. Keep the route away from water.',
        'Kies **NPC’s en routes**. Plaats één bewaker op land. Selecteer zijn stip en klik daarna op land voor twee patrouillepunten. Houd de route weg van water.'),
      t('Save with [Ctrl+S]. Use **Play level (F5)**. Walk from the start to the second area and watch the guard turn at both points. Export the mod from Studio when satisfied. A JSON map export alone is an editing file.',
        'Bewaar met [Ctrl+S]. Kies **Speel level (F5)**. Loop van het startpunt naar het tweede vlak en controleer of de bewaker op beide punten keert. Exporteer daarna de mod in Studio. Een losse JSON-kaart gebruik je om verder te bewerken.')) +
    h(t('An existing world in 1.1.0','Een bestaande wereld in 1.1.0')) +
    steps(
      t('In **Levels**, select [v_ext] (Venice hub). Choose **Open top view** for placement properties or open the 3D editor for precise changes. [v_canal] is a separate level.',
        'Kies in **Levels** [v_ext] (de centrale wijk van Venetië). Open het bovenaanzicht voor plaatsingsgegevens of de 3D-editor voor nauwkeurige wijzigingen. [v_canal] is een apart level.'),
      t('In 3D, open inventory with [N]. Search by name or number. Drag an available prop onto a surface. Click the intended instance in the hierarchy and note its group and placement number. The same object ID can occur more than once.',
        'Open in 3D de inventaris met [N]. Zoek op naam of nummer. Sleep een beschikbaar voorwerp naar een oppervlak. Klik de juiste instantie in de boom aan en noteer de groep en het plaatsingsnummer. Een object-ID kan meermaals voorkomen.'),
      t('Press [F] to frame it. Hold the right mouse button and use [WASD] to fly. Release the mouse button. Use [W] to move, [E] to rotate or [R] to scale. Save and try [F5] in this level.',
        'Breng de selectie in beeld met [F]. Houd de rechtermuisknop vast en vlieg met [WASD]. Laat de muisknop los. Gebruik [W] om te verplaatsen, [E] om te draaien en [R] om te schalen. Bewaar en probeer [F5] in dit level.')) +
    details(t('Attach C++ to a specific guard','Koppel C++ aan één bewaker'),
      p(t('Place a supported guard from **Guards**, right-click that instance and choose **Create C++ script…**. Accept a project copy when prompted. Edit the generated callback, build and verify the placement number in the F5 activation message. Restore **Game AI** to disconnect the callback.',
        'Plaats een ondersteunde bewaker uit **Bewakers**. Klik met rechts op die instantie en kies **C++-script maken…**. Kies een projectkopie als Studio dat vraagt. Bewerk de gegenereerde functie, bouw en controleer het plaatsingsnummer in de melding tijdens F5. Kies weer de gewone spel-AI om de functie los te koppelen.'))) +
    '<section id="canal" aria-labelledby="canal-title"><h2 id="canal-title">Venice Canal · Blue Hour &amp; Afterglow</h2>' +
    p(t('Both atmospheres work with **PAL and USA**. They only affect **04 · v_canal**. The Venice hub [03 · v_ext] stays unchanged. These are level settings for water, sky, light and fog. They work without a GLSL shader or an HD pack.',
      'Beide sferen werken met **PAL en USA**. Ze veranderen alleen **04 · v_canal**. De centrale wijk van Venetië [03 · v_ext] blijft ongewijzigd. Het gaat om levelinstellingen voor water, lucht, licht en mist. Ze werken zonder GLSL-shader of HD-pakket.')) +
    links(['../Venice-Canal-1.0.0.zip',t('Venice Canal 1.0.0 · two mods and projects (ZIP)','Venice Canal 1.0.0 · twee mods en projecten (ZIP)')]) +
    table([t('Choose one','Kies één sfeer'),t('File under Mods','Bestand in Mods')],[
      ['Blue Hour','[venice-blue-hour.sly3mod] '+t('Moonlight, cool reflections and violet mist.','Maanlicht, koele weerspiegelingen en violette nevel.')],
      ['Afterglow','[venice-afterglow.sly3mod] '+t('Amber light, warm clouds and turquoise water.','Amberkleurig licht, warme wolken en turquoise water.')]
    ]) +
    steps(
      t('Extract the outer ZIP. In **SafeHouse → Sly 3 → Mods → Import mod…**, select one intact [.sly3mod] from [Venice Canal/Mods]. Enable one of these two at a time. Restart Sly 3 and visit the canal. Older builds can import the file without applying the effect.',
        'Pak de buitenste ZIP uit. Kies in **SafeHouse → Sly 3 → Mods → Importeer mod** één ongeopend [.sly3mod]-bestand uit [Venice Canal/Mods]. Activeer één van de twee tegelijk. Herstart Sly 3 en ga naar het kanaal. Oudere versies kunnen de mod importeren zonder het effect te tonen.'),
      t('To edit, open a copy of [Projects/Blue Hour.slyn] or [Projects/Afterglow.slyn] in Studio 1.1.0. Link your game data, choose [04 · v_canal] and open **Water and lighting**. Test with [F5]. Check the export region after changing just one edition.',
        'Open om te bewerken een kopie van [Projects/Blue Hour.slyn] of [Projects/Afterglow.slyn] in Studio 1.1.0. Koppel je spelgegevens, kies [04 · v_canal] en open **Water en licht**. Test met [F5]. Controleer de doelregio bij export als je maar één editie hebt gewijzigd.')) +
    '</section>' +
    h(t('Campaign Studio · local preview','Campagnestudio · lokale preview')) +
    p(t('Open **Example**, select a chapter and put an **Objective** on a reachable tile. Use [F5] to start there. Visit the gold target, then the green exit. In a compatible game, hold [R1 + D-pad Down] for 0.7 seconds on foot on clear ground to enter or leave an installed route.',
      'Open **Voorbeeld**, selecteer een hoofdstuk en plaats een doel op een bereikbaar vak. Start met [F5] in dat hoofdstuk. Ga naar het gouden doel en de groene uitgang. Houd in een geschikt spel te voet op een vrije plek [R1 + D-pad omlaag] 0,7 seconde vast om een geïnstalleerde route te starten of te verlaten.')) +
    check(t('Reopen with the same disc edition. A route runs inside the active world. An edit to retail geometry can be region-specific. Check the target listed by the exporter.',
      'Open opnieuw met dezelfde discversie. Een route draait binnen de actieve wereld. Een wijziging aan bestaande geometrie kan regiospecifiek zijn. Controleer het doel dat de export aangeeft.')) +
    links([sdk('h/sly/npc.h'),'sly/npc.h'],[sdk('h/sly/level.h'),'sly/level.h'], [docs+'guide/Worlds.md',t('World editor','Wereldeditor')]));

  chapter('play','both', t('F5 and camera controls','F5 en camerabediening'),
    t('Choose the test that matches your project. The editor view, the play camera and a temporary camera preview each have their own controls.',
      'Kies de test die bij je project past. De editorweergave, de spelcamera en een tijdelijke camerapreview hebben elk hun eigen bediening.'),
    'f5 playtest play live game mouse muis bediening controls camera focus fov shift f1 stop',
    table([t('Project','Project'),t('Where F5 starts','Waar F5 begint')],[
      ['Logic Studio',t('In a temporary Test World using the selected PAL or USA data. Check the permissions and the package fingerprint before starting.',
        'In een tijdelijke Testwereld met de gekozen PAL- of USA-gegevens. Controleer de rechten en de bestandsvingerafdruk voor je start.')],
      [t('Existing level','Bestaand level'),t('In the level you edited. Save before testing. After changes, load the level again.',
        'In het bewerkte level. Bewaar voor de test en laad het level na wijzigingen opnieuw.')],
      ['C++',t('Usually Venice free roam. In 1.1.0, disable **Build → Free roam in Venice (F5)** for the normal start. In the preview use the arrow next to **Test mod**.',
        'Doorgaans vrij rondlopen in Venetië. Zet in 1.1.0 **Build → Vrij rondlopen in Venetië (F5)** uit voor de gewone start. Gebruik in de preview het pijltje naast de modtest.')],
      [t('New world','Nieuwe wereld'),t('Use **Play level (F5)** in the map editor to test the drawn terrain. Temporary inventory placements made while playing last only for this session.',
        'Gebruik **Speel level (F5)** in de kaarteditor voor het getekende terrein. Tijdelijke plaatsingen uit de inventaris tijdens het spelen gelden alleen voor die sessie.')]
    ]) +
    h(t('Get control back · local preview','Besturing terugnemen · lokale preview')) +
    p(t('In an embedded level test, click the game or press [F5] to take control. [Shift+F1] releases the mouse while play continues. Choose **Stop** or [Shift+F5] to return to the editor camera and selection. Older runtimes may open a separate window. The game uses your SafeHouse control and camera settings.',
      'Klik bij de ingebouwde leveltest in het spel of druk op [F5] om te spelen. Met [Shift+F1] geef je de muis vrij terwijl het spel doorgaat. Kies **Stoppen** of [Shift+F5] om terug te keren naar de editorcamera en selectie. Oudere versies kunnen een apart venster openen. Het spel gebruikt je besturing en camera-instellingen van SafeHouse.')) +
    h(t('Preview a field of view for eight seconds','Bekijk acht seconden een andere beeldhoek')) +
    steps(
      t('From a compatible C++ project, choose **Debug → Start test with camera preview** and allow camera access for this test. Ordinary F5 and read-only inspection keep the slider hidden.',
        'Kies in een geschikt C++-project **Debug → Start test met camerapreview** en geef voor deze test cameratoegang. Bij gewoon F5 en alleen-lezeninspectie blijft de schuifregelaar verborgen.'),
      t('Open **Live Game**. Set **Vertical FOV** between 20° and 110° and choose **Preview 8 s**. Try 60° then 40° from the same spot. A lower value zooms in.',
        'Open **Live game**. Stel **Beeldhoek** in tussen 20° en 110° en kies **Preview 8 s**. Probeer op dezelfde plaats 60° en daarna 40°. Een lagere waarde zoomt in.'),
      t('Choose **Reset** to return early or wait for the timer. Closing the Live Game view alone can leave a test running. End the test before rebuilding.',
        'Kies **Herstel** om eerder terug te keren of wacht op de timer. Bij het sluiten van alleen de Live game-weergave kan de test doorlopen. Beëindig de test voor je opnieuw bouwt.')) +
    links(['#save',t('Save the result','Resultaat bewaren')], [docs+'guide/Debugging.md',t('Debugging tools','Foutopsporing')]));

  chapter('save','both', t('Save and reopen','Bewaar en open opnieuw'),
    t('Keep the files needed to reproduce a change. Reopen the project before sharing it so you can catch missing assets or a link to the wrong edition.',
      'Bewaar alles wat nodig is om een wijziging te herhalen. Open het project opnieuw voor je het deelt. Zo ontdek je ontbrekende bestanden of een verwijzing naar de verkeerde regio.'),
    'save as openen open herstel backup autosave undo redo bewaren ctrl s slyn recovery git',
    steps(
      t('In Logic Studio use [Ctrl+S] for [Beacon.slyn]. Use [Ctrl+Shift+S] for a new copy. An incomplete graph can be saved as a draft. **Validate** must pass before testing or export.',
        'Bewaar in Logic Studio [Baken.slyn] met [Ctrl+S]. Gebruik [Ctrl+Shift+S] voor een nieuwe kopie. Ook een onvolledig schema kun je als ontwerp bewaren. Voor testen of export moet **Controleren** slagen.'),
      t('Close the project and reopen it with [Ctrl+O]. Select the beacon and compare [Y = 500], [Radius = 150] and the message. Open **Logic** and check the wires. Run [F5] again.',
        'Sluit het project en open het opnieuw met [Ctrl+O]. Selecteer het baken en vergelijk [Y = 500], [Straal = 150] en het bericht. Controleer de lijnen onder **Logica** en start weer met [F5].'),
      t('For a regular C++ project, keep the full folder including [src], [include], the project descriptor and assets. For a world edit, reconnect the original extraction from the same region.',
        'Bewaar bij een gewoon C++-project de hele map met [src], [include], de projectbeschrijving en de assets. Koppel bij een levelwijziging de oorspronkelijke extractie uit dezelfde regio.')) +
    note(t('Changes from another editor','Wijzigingen uit een andere editor'),t('If Studio detects an external edit, use **Save a copy** before reopening the disk version. Compare the two files. For an older project, keep the migration backup and a separate copy of the loose source files.',
      'Meldt Studio een externe wijziging? Bewaar eerst een kopie voordat je de versie op schijf opent. Vergelijk beide bestanden. Bewaar bij een oud project de migratieback-up en een afzonderlijke kopie van de losse bronbestanden.')) +
    check(t('A [.sly3mod] is a playable package. A compiled WebAssembly module cannot restore your editable C++ project or graph.',
      'Een [.sly3mod] is een speelbaar pakket. Met een gecompileerde WebAssembly-module kun je het bewerkbare C++-project of schema niet terughalen.')) +
    links(['#export',t('Build a package','Pakket bouwen')],['#fixes',t('Recover from an error','Fouten oplossen')]));

  chapter('export','both', t('Build and review permissions','Bouw en controleer rechten'),
    t('Export a package to a normal folder. Keep the mod library for the import step so the launcher can check the package and show the review.',
      'Exporteer een pakket naar een gewone map. Laat de launcher het daarna in de modbibliotheek importeren en controleren.'),
    'permissions approvals rechten machtigingen manifest publish release manager .sly3mod ctrl e sha-256 wasm',
    h(t('Logic Studio · local preview','Logic Studio · lokale preview')) +
    steps(
      t('In **Advanced → Project settings**, check the author, version and package ID. Keep the generated [logic-] ID for updates. Increase the version, for example from [1.0.0] to [1.0.1].',
        'Controleer bij **Uitgebreid → Projectinstellingen** maker, versie en pakket-ID. Houd bij updates dezelfde gegenereerde ID met [logic-] aan. Verhoog de versie, bijvoorbeeld van [1.0.0] naar [1.0.1].'),
      t('Choose **Validate**. Resolve each issue and test with [F5]. Check **Requested permissions** before export. The beacon with the L1 branch and the optional HUD requests all groups below.',
        'Kies **Controleren**. Los elke melding op en test met [F5]. Controleer vóór export de **Gevraagde rechten**. Het baken met de L1-vertakking en de optionele HUD vraagt alle groepen hieronder.')) +
    table([t('Reason','Reden'),t('Requested by Logic Studio','Door Logic Studio aangevraagd')],[
      [t('Base runtime and HUD','Basis en HUD'),'[runtime.basic] [hud.write]'],
      [t('Read player position or events','Spelerpositie of gebeurtenissen lezen'),'[player.read] [entity.read]'],
      [t('Load and place a model','Model laden en plaatsen'),'[assets.read] [assets.write] [entity.write] [mesh.write]'],
      [t('Read buttons or sticks','Knoppen of sticks uitlezen'),'[input.read]'],
      [t('Draw the optional HUD','Optionele HUD tekenen'),'[ui.draw]']
    ]) +
    p(t('Choose **Export .sly3mod** or [Ctrl+E]. Check the destination and SHA-256 in the build log. One Logic package targets PAL and USA on compatible hosts with WebAssembly support. Remove all controller input nodes to drop [input.read].',
      'Kies **Exporteer .sly3mod** of [Ctrl+E]. Controleer bestemming en SHA-256 in het buildlog. Eén Logic-pakket richt zich op PAL en USA op geschikte versies met WebAssembly-ondersteuning. Verwijder alle knopen die besturingsinvoer lezen om [input.read] weg te laten.')) +
    h(t('Other Studio projects','Andere Studio-projecten')) +
    p(t('For C++, build with [Ctrl+Shift+B] and open **Project Overview → Release Manager**. Check dependencies, choose a fresh output folder and inspect the resulting package. For a world project, save the changes and choose **Export mod**. Verify the edition printed in the review.',
      'Bouw C++ met [Ctrl+Shift+B] en open het uitgavebeheer via het projectoverzicht. Controleer afhankelijkheden, kies een nieuwe uitvoermap en inspecteer het pakket. Bewaar bij een wereldproject eerst je werk en kies **Mod exporteren**. Controleer de regio in het overzicht.')) +
    p(t('For C++ level edits in 1.2 Dev, check **Project Overview** after saving. Right-click a saved [v_ext] edit in Project Explorer and choose **Transfer move to USA** or **Transfer move to PAL**. Studio can copy translations of the 18 standing lamps when both original groups match. Check the result with F5. Rotations, mixed changes and a destination with existing edits need a separate edit per edition.',
      'Bekijk het projectoverzicht nadat je C++-levelwijzigingen in 1.2 Dev hebt opgeslagen. Klik in de projectverkenner met rechts op de opgeslagen bewerking van [v_ext]. Kies **Zet verplaatsing over naar USA** of **Zet verplaatsing over naar PAL**. Studio kan verplaatsingen van de 18 staande lantaarns overnemen als beide originele groepen overeenkomen. Controleer het resultaat met F5. Bewerk rotaties, gemengde wijzigingen en een bestaande doelbewerking per editie.')) +
    note(t('My level mentions Objects.bin','Mijn level meldt een fout rond Objects.bin'),
      t('A single move can replace an entire group. Updated 1.2 development builds accept 64 MiB per [Objects.bin], 16 level files and 256 MiB of level data across PAL and USA. The complete C++ package with level edits can reach 288 MiB. Use a matching game build. An older host may reject the package. Split worlds into separate projects if needed. Keep the original binary intact.',
        'Eén verplaatsing kan een hele groep vervangen. Bijgewerkte ontwikkelversies van 1.2 accepteren 64 MiB per [Objects.bin], 16 levelbestanden en 256 MiB aan leveldata voor PAL en USA samen. Het volledige C++-pakket met levelwijzigingen mag 288 MiB groot zijn. Gebruik een bijpassende spelversie. Een oudere versie kan het pakket weigeren. Verdeel werelden zo nodig over projecten. Laat de originele bestanden intact.')) +
    check(t('Only include material you can share. Keep your source, game extraction and private test data out of the player download. A successful build still needs a game test.',
      'Lever alleen materiaal mee dat je mag delen. Houd je bronproject, uitgepakte spel en privétestgegevens buiten de spelersdownload. Test ook na een geslaagde build in het spel.')) +
    links([sdk('api/cli'),t('CLI commands','CLI-opdrachten')],apiLink,['#install',t('Install and verify','Installeren en testen')]));

  chapter('install','game',t('Install on PAL and USA','Installeer op PAL en USA'),
    t('Use the same SafeHouse installation every time. The portable and installed Windows editions keep separate profiles. F5 uses its own temporary approval.',
      'Gebruik telkens dezelfde SafeHouse-installatie. De geïnstalleerde en draagbare Windows-versie hebben aparte profielen. F5 gebruikt een eigen tijdelijke goedkeuring.'),
    'launcher installeren import disable restore remove region pal europe usa review enable grant',
    steps(
      t('Close the running game. In SafeHouse select **Sly 3 → Mods → Import mod…**. Choose the unopened [.sly3mod]. On supported desktop builds you can also drop the file into Mods.',
        'Sluit het draaiende spel. Kies in SafeHouse **Sly 3 → Mods → Mod importeren…**. Selecteer de ongeopende [.sly3mod]. In ondersteunde desktopversies kun je het bestand ook naar Mods slepen.'),
      t('Check the name, version, supported disc editions and dependencies. Read the permissions. If a capability is unavailable, choose a compatible build or a documented alternative for this mod.',
        'Controleer naam, versie, ondersteunde discversies en afhankelijkheden. Lees de rechten. Ontbreekt een functie? Gebruik een geschikte spelversie of een gedocumenteerd alternatief voor deze mod.'),
      t('Choose **Install**. For a trusted code mod, choose **Grant and enable** after review. If the package changes, read the new review. A bundled sample can start disabled.',
        'Kies **Installeren**. Geef een vertrouwde codemod na controle toestemming en schakel hem in. Lees bij een gewijzigd pakket de nieuwe beoordeling. Een meegeleverd voorbeeld kan uitgeschakeld beginnen.'),
      t('Start the targeted level. For the beacon, find a clear area, leave its radius and walk back in. Check the message, turn and L1 branch. Disable the package, restart and repeat in the same place.',
        'Start het bedoelde level. Zoek voor het baken een vrije plek, verlaat de straal en loop terug naar binnen. Controleer bericht, draaiing en L1-vertakking. Schakel het pakket uit, herstart en herhaal op dezelfde plek.')) +
    '<div data-review></div>' +
    note(t('Edition matters','De regio telt'),t('PAL may appear as **Europe**. Only repeat with USA if the package supports that edition and you have its data. A regional object patch can target just one edition. A shared package can still require different host capabilities on each platform.',
      'PAL kan als **Europe** verschijnen. Herhaal voor USA als het pakket die editie ondersteunt en je de juiste spelgegevens hebt. Een objectpatch kan voor één regio bedoeld zijn. Ook bij hetzelfde pakket kan de benodigde spelondersteuning per platform verschillen.')) +
    links(['#shaders',t('After shader import','Na een shaderimport')],['https://github.com/Mr-Shakos/SafeHouse/releases/latest',t('SafeHouse releases','SafeHouse-uitgaven')],[docs+'universal/README.md',t('PAL and USA samples','Voorbeelden voor PAL en USA')],['#fixes',t('Import problems','Importproblemen')]));

  chapter('graphics','game', t('Graphics quality','Grafische kwaliteit'),
    t('In SafeHouse choose Settings → Graphics → Sly 3 → Graphics preset. Pick a starting point for your device. This keeps your shader choice and mod approvals separate.',
      'Kies in SafeHouse Instellingen → Grafisch → Sly 3 en open de kwaliteitskeuze. Kies een startpunt voor je apparaat. Je shaderkeuze en modtoestemmingen blijven apart.'),
    'quality low medium high ultra cinematic custom trial aniso taa msaa fsr pom pbr shadow graphics performance presets resolutie',
    h(t('Preset targets · 94e3b92','Doelwaarden · 94e3b92')) +
    table([t('Preset','Stand'),t('3D image','3D-beeld'),'MSAA',t('Distance','Afstand'),'POM / PBR'],[
      ['Low','FSR 1 · 59%',t('Off','Uit'),'75%','0% / 0%'],
      ['Medium','FSR 1 · 77%',t('Off','Uit'),'100%','0% / 75%'],
      ['High',t('Native','Eigen resolutie'),'2×','150%','50% / 100%'],
      ['Ultra',t('Native','Eigen resolutie'),'4×','200%','200% / 200%']
    ]) +
    p(t('FSR percentages apply per axis. Without FSR, Low and Medium use up to 720 and 1080 lines. The GPU limits MSAA. Texture filtering targets 1×, 4×, 8× and 16× respectively for compatible replacement textures with mipmaps.',
      'De FSR-percentages gelden per as. Zonder FSR gebruiken Low en Medium maximaal 720 en 1080 lijnen. De GPU begrenst MSAA. Het filterdoel is achtereenvolgens 1×, 4×, 8× en 16× voor geschikte vervangende textures met mipmaps.')) +
    note(t('Why a material can look unchanged','Waarom een materiaal hetzelfde oogt'),t('Parallax (POM) and material response (PBR) are ceilings. High caps 80% parallax at 50% and leaves 30% at 30%. You need a material pack with suitable maps.',
      'Reliëf (POM) en materiaalreactie (PBR) hebben een bovengrens. High beperkt 80% reliëf tot 50% en laat 30% op 30%. Je hebt een materiaalpakket met passende kaarten nodig.')) +
    h(t('Advanced graphics · local preview','Geavanceerde instellingen · lokale preview')) +
    steps(
      t('Open **Advanced graphics** and choose **Start a trial before editing**. Editing a preset creates **Custom**. Changes apply on the next launch. Begin with **Recommended · Medium** if unsure.',
        'Open **Advanced graphics** en kies **Start a trial before editing**. Een gewijzigde voorinstelling wordt **Custom**. De wijzigingen gelden bij de volgende start. Begin bij twijfel met **Recommended · Medium**.'),
      t('Turn off FSR and use **Native** to adjust resolution scale from 50% to 200%. FSR replaces that scale. Keep the same window and camera. Try 100% and 75% before changing MSAA or the 75–300% draw distance.',
        'Zet FSR uit en kies **Native** om de resolutieschaal van 50% tot 200% te wijzigen. FSR vervangt die schaal. Houd venster en camera gelijk. Probeer 100% en 75% voordat je MSAA of de zichtafstand van 75–300% wijzigt.'),
      t('Under **Textures and meshes**, compare trilinear filtering on a sloped road. Try a shorter parallax range and a wider fade. **Cinematic** requires a compatible active mesh pack and sufficient capacity. Otherwise SafeHouse falls back to Ultra.',
        'Vergelijk onder **Textures and meshes** trilineaire filtering op een hellende weg. Probeer een korter reliëfbereik met een geleidelijkere overgang. **Cinematic** vereist een geschikt actief meshpakket en voldoende capaciteit. Anders valt SafeHouse terug op Ultra.'),
      t('After one trial launch the old settings return. Choose **Keep trial settings** or **Discard trial**. For later changes, use **Restore previous Custom** when offered.',
        'Na één proefstart keren de oude instellingen terug. Kies **Keep trial settings** of **Discard trial**. Gebruik bij latere wijzigingen **Restore previous Custom** als die optie beschikbaar is.')) +
    check(t('Repeat the same route at the same output resolution. Note frame time and inspect the HUD, distant edges and reflections. A steady 16.7 ms per frame is about 60 fps. Record your own device results.',
      'Herhaal dezelfde route bij dezelfde uitvoerresolutie. Noteer de frametijd en bekijk HUD, verre randen en reflecties. Een stabiele 16,7 ms per beeld komt overeen met ongeveer 60 fps. Noteer je eigen metingen.')) +
    links(['#shaders','Shader Studio'],[site('','#materials'),t('Material examples','Materiaalvoorbeelden')]));

  chapter('shaders','both',t('Shader Studio and Studio Look','Shader Studio en Studio Look'),
    t('Compare one scene with the effect off and on. First use the original textures, then repeat with your material pack. A shader style and a graphics preset do different jobs.',
      'Vergelijk dezelfde scène met het effect uit en aan. Gebruik eerst de gewone textures en herhaal daarna met je materiaalpakket. Een shaderstijl en een kwaliteitsstand hebben elk hun eigen functie.'),
    'glsl shader studio look luna notte cinematic v1 v2 lut ao ssr taa pbr pom fog water shader-engine laguna quick start snelstart import',
    links(online, [site('lab/', '&sample=laguna'),t('Edit Laguna','Bewerk Laguna')],preview) +
    h(t('Quick start after import','Snelstart na import')) +
    p(t('Keep a copy of the previous [shader-engine] package. In **SafeHouse → Sly 3 → Mods**, import the [.sly3mod] file. Check its author, permissions and replacement warning. Enable it only if you agree.',
      'Bewaar eerst je vorige [shader-engine]-pakket. Importeer het [.sly3mod]-bestand in **SafeHouse → Sly 3 → Mods**. Controleer maker, rechten en de eventuele vervangingsmelding. Activeer alleen bij akkoord.')) +
    note(versions.preview,t('The matching Windows launcher opens **Shaders** automatically after import and approval. Select the imported look and save. Start the game to check the result. Laguna needs a build with v2 image support.',
      'De bijbehorende Windows-launcher opent **Shaders** automatisch na import en goedkeuring. Kies de geïmporteerde stijl, sla op en start het spel. Voor Laguna heb je ondersteuning voor v2-afbeeldingen nodig.')) +
    note(versions.release,t('Use a v1 shader. Open **Shaders** from **Mods** yourself. Earlier launchers may list the look as **Studio Look**. Select it, save and start the game.',
      'Gebruik een v1-shader. Open zelf **Shaders** via **Mods**. Een eerdere launcher kan de stijl als **Studio Look** tonen. Kies de stijl, sla op en start het spel.')) +
    links([site('lab/guide.html','#install'),t('Install Luna Notte','Luna Notte installeren')],[site('lab/guide.html','#rollback'),t('Restore the previous look','Vorige stijl herstellen')],['#canal',t('Venice Canal · Blue Hour and Afterglow without GLSL','Venice Canal · Blue Hour en Afterglow zonder GLSL')]) +
    h(t('Studio 1.1.0 · edit a v1 project','Studio 1.1.0 · bewerk een v1-project')) +
    steps(
      t('Copy [Samples/shader-studio/Studio Look.slyn] with its sources. Open it or choose **New project → Advanced… → Code and HUD → Shader Studio · GLSL**.',
        'Kopieer [Samples/shader-studio/Studio Look.slyn] met de bronbestanden. Open het project of kies **Nieuw project → Uitgebreid… → Code en HUD → Shader Studio · GLSL**.'),
      t('In [src/post.frag], adjust [radius]. Keep the [// @sf] parameter lines if you use sliders. Run **Check GLSL**. Select an error to jump to the file and line.',
        'Wijzig [radius] in [src/post.frag]. Laat de parameterregels met [// @sf] staan als je schuifregelaars gebruikt. Kies **Check GLSL**. Klik op een fout om naar het bestand en de regel te springen.'),
      t('Press [F5] in Studio to test your copy before exporting it for regular play.',
        'Test je kopie met [F5] in Studio voordat je de mod voor het gewone spel exporteert.')) +
    note(t('Compare one variable at a time','Wijzig één ding tegelijk'),t('The browser preview uses an image. Compilation verifies the source. For water or depth, use the actual game. Compare the same camera at [04 · v_canal], then inspect a bright exterior and a dark interior. Watch for bright rims and changes to HUD text.',
      'De browserpreview gebruikt een afbeelding. Compilatie controleert de bron. Beoordeel water en diepte in het spel. Vergelijk dezelfde camera in [04 · v_canal] en bekijk daarna een lichte buitenruimte en een donker interieur. Let op lichte randen en veranderingen in HUD-tekst.')) +
    h(t('Studio 1.2.0 · combine v2 effects','Studio 1.2.0 · combineer v2-effecten')) +
    steps(
      t('Choose **v2 copy…** outside your source folder. The copy adds [src/pipeline.json]. A v2 package needs a matching editor, builder and game. Keep your working v1 project.',
        'Kies **v2 copy…** buiten je bronmap. De kopie krijgt [src/pipeline.json]. Een v2-pakket vereist een passende editor, bouwer en game. Bewaar je werkende v1-project.'),
      t('Add one pass, such as **Multiscale glow**, and compare its strength at a fixed time. For **Local lights**, choose the world, enter coordinates in cm with Z up and click **Apply**. Use a technique with depth. Set **Game output → Final image** before export.',
        'Voeg één effect toe, bijvoorbeeld **Multiscale glow**, en vergelijk de sterkte bij een vaste tijd. Kies bij **Local lights** de wereld en vul coördinaten in cm met Z omhoog in. Kies **Apply** en gebruik een techniek met diepte. Zet voor export **Game output → Final image**.'),
      t('On supported Windows builds, inspect **Lighting and water** for the lamp limit and optional v2 limits for ambient occlusion (AO) and screen-space reflections (SSR). For TAA in the v2 pause menu, first turn MSAA and FSR off. Check moving edges and camera turns in game.',
        'Controleer bij geschikte Windows-versies onder **Lighting and water** het lampenbudget en de optionele v2-limieten voor omgevingsschaduw (AO) en schermreflecties (SSR). Zet voor TAA in het v2-pauzemenu eerst MSAA en FSR uit. Controleer bewegende randen en cameradraaiingen in het spel.')) +
    links([site('lab/'),t('Open the browser editor','Open de browsereditor')], [site('lab/guide.html'),t('Luna Notte and rollback','Luna Notte en herstel')],['#graphics',t('Quality settings','Kwaliteit instellen')]));

  chapter('fixes','both',t('Troubleshooting','Problemen oplossen'),
    t('Start at the first step that fails. Expand a symptom to see what to inspect and what to try next.',
      'Begin bij de eerste stap die mislukt. Open een probleem om te zien wat je kunt controleren en hoe je verder komt.'),
    'troubleshooting error problems fout foutmeldingen installatie toetsen help zwart scherm shaderc ontbreekt stuck',
    details(t('No Easy or Advanced tabs','Geen tabbladen Eenvoudig of Uitgebreid'),
      p(t('Check the Studio version. The two tabs belong to Logic Studio in the local preview. In 1.1.0, use the HUD form or New world to work without code.',
        'Controleer je Studio-versie. De twee tabbladen horen bij Logic Studio in de lokale preview. Gebruik in 1.1.0 het HUD-formulier of Nieuwe wereld om zonder code te werken.')) + links(['#advanced','HUD'],['#levels',t('New world','Nieuwe wereld')])) +
    details(t('F5 is grey or the game window has no input','F5 is grijs of het spel reageert niet'),
      p(t('Connect the extracted game folder, check the selected region and close any previous test. Logic Studio needs a matching runtime with Test World and WebAssembly. In an embedded level test, click the image to regain focus.',
        'Koppel de uitgepakte spelmap, controleer je regio en sluit een vorige test af. Logic Studio heeft een passende versie met Testwereld en WebAssembly nodig. Klik bij de ingebouwde leveltest in het beeld om de besturing terug te krijgen.')) + links(['#start',t('Connect data','Gegevens koppelen')],['#play',t('Test controls','Testbediening')])) +
    details(t('My GLB fails to import or looks flat','Mijn GLB wordt geweigerd of mist detail'),
      p(t('Try a simple static triangle mesh under 1 MiB with data embedded in one GLB. Check the texture coordinates and base colour. Use an animation project for rigged models. For a regular project scene, check the gameplay binding as well.',
        'Probeer een eenvoudig statisch driehoeksmodel onder 1 MiB met alle gegevens in één GLB. Controleer de UV-coördinaten en basiskleur. Gebruik een animatieproject voor modellen met een skelet. Controleer bij een gewone projectscène ook de spelkoppeling.')) + links(['#model','GLB'],['#animation',t('Clips and rigs','Clips en skeletten')])) +
    details(t('A wire will not connect or validation fails','Een verbinding of controle mislukt'),
      p(t('Match output to input and check the port type. Disconnect the current wire from an occupied input. Clear a direct object target before wiring a blue port. Remove cycles and unreachable actions. Validate and click the diagnostic to open the inspector.',
        'Verbind een uitgang met een ingang van hetzelfde type. Verwijder een bestaande lijn bij een bezette ingang. Wis een direct gekozen object voordat je een blauwe poort verbindt. Verwijder lussen en onbereikbare acties. Klik na controle op de melding om de inspector te openen.')) + links(['#logic',t('Port types','Poorttypen')])) +
    details(t('The beacon is visible but the message is missing','Het baken is zichtbaar maar het bericht ontbreekt'),
      p(t('Check the target and height. The area measures 3D distance. Leave the radius completely and return. Confirm [hud.write] and use a short ASCII message. Temporarily test without other HUD mods.',
        'Controleer doel en hoogte. De afstand telt in drie dimensies. Verlaat de straal helemaal en loop terug. Controleer [hud.write] en gebruik een kort ASCII-bericht. Probeer tijdelijk zonder andere HUD-mods.')) + links(['#easy',t('Try the trigger','Probeer de trigger')])) +
    details(t('It works in F5 but not in SafeHouse','Het werkt in F5 maar niet in SafeHouse'),
      p(t('Open the same installed or portable copy. Check approval, package version, dependencies, supported region and level. Reimport a higher version after a change. If the launcher reports a conflict, isolate the two packages before changing anything else.',
        'Open dezelfde geïnstalleerde of draagbare versie. Controleer goedkeuring, pakketversie, afhankelijkheden, regio en level. Importeer na een wijziging een hogere versie. Bij een conflict test je eerst de twee betrokken pakketten afzonderlijk.')) + links(['#install',t('Check both editions','Controleer beide regio’s')])) +
    details(t('Black screen or no visible shader change','Zwart scherm of geen zichtbaar shaderverschil'),
      p(t('Close the game. In the launcher disable the new shader and choose Medium. A one-launch trial restores the previous graphics settings automatically. Confirm a clean picture before trying v1 on [94e3b92]. Check the [shader-engine] slot, active style and Vulkan shader compiler. Compare the same camera and level.',
        'Sluit het spel. Zet de nieuwe shader in de launcher uit en kies Medium. Na één proefstart keren de vorige instellingen automatisch terug. Controleer eerst of je beeld hebt en probeer dan v1 op [94e3b92]. Controleer [shader-engine], de gekozen stijl en de Vulkan-shadercompiler. Vergelijk dezelfde camera en hetzelfde level.')) + links(['#graphics',t('Graphics settings','Grafische instellingen')],['#shaders','Shader Studio'])) +
    note(t('If you still need help','Als het probleem blijft'),t('Record your Studio and game versions, PAL or USA, the renderer, project type, package ID and the first error in the build log. Include the steps that reproduce it and remove private paths or account data.',
      'Noteer de versies van Studio en het spel, PAL of USA, de renderer, het projecttype, de pakket-ID en de eerste fout in het buildlog. Vermeld hoe je de fout herhaalt. Verwijder privégegevens en persoonlijke bestandspaden.')) +
    links(manual,apiLink,[site('lab/guide.html'),t('Shader recovery','Shaderherstel')]));
  return content;
}
