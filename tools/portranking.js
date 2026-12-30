const fs = require('fs');
require('../assets/filet');
const Protocoles = require('../assets/protocols');

// Lire le contenu du fichier texte
const fileContent = fs.readFileSync('proxy.txt', 'utf8');
const types = Protocoles.selection();
const ports = fileContent.split(/\r?\n/)
  .flatMap((ligne) => Protocoles.developperLigne(ligne, types, types).map((p) => String(p.port)));

// Compter le nombre d'occurrences de chaque port
const portCounts = {};
ports.forEach(port => {
  if (portCounts[port]) {
    portCounts[port]++;
  } else {
    portCounts[port] = 1;
  }
});

// Afficher les résultats
const portsRanked = Object.keys(portCounts).map(port => ({ port, count: portCounts[port] }));

// Trier le tableau en fonction du nombre d'occurrences (count) de manière décroissante
portsRanked.sort((a, b) => b.count - a.count);

// Afficher le classement
console.log('Classement des ports par fréquence d\'occurrence:');
portsRanked.forEach((entry, index) => {
  console.log(`${index + 1}. Port: ${entry.port}, Occurrences: ${entry.count}`);
});
