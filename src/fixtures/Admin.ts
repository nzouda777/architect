import type { Accueil, Contenu, Vue } from "@/ecrans/admin/Admin/vues";

// Personnes et chiffres inventés, repris des maquettes.
export const ADMINISTRATRICE = { nom: "Camille Tremblay", prenom: "Camille", initiales: "CT", detail: "Administratrice" };
export const PASTILLES = { review: 12, chal: 2, pay: 4 };

export const CONTENUS: Record<Vue, Contenu> = {
  "home": {
    "chiffres": [
      {
        "valeur": "4 820",
        "detail": "+18 % en un mois"
      },
      {
        "valeur": "212",
        "detail": "+24 en un mois"
      },
      {
        "valeur": "20",
        "detail": "+3 en un mois"
      },
      {
        "valeur": "9 490 $",
        "detail": "+12 % en un mois"
      }
    ],
    "rangees": []
  },
  "users": {
    "chiffres": [
      {
        "valeur": "6 140",
        "detail": "96 % avec accord parental"
      },
      {
        "valeur": "318",
        "detail": "212 actifs cette semaine"
      },
      {
        "valeur": "2 905",
        "detail": "1 000 abonnés"
      }
    ],
    "rangees": [
      {
        "id": "exemple-1",
        "cellules": [
          {
            "texte": "Mélanie Gagnon"
          },
          {
            "texte": "Enseignante, 4e année"
          },
          {
            "texte": "École des Érables"
          },
          {
            "texte": "Active",
            "statut": "bon"
          }
        ]
      },
      {
        "id": "exemple-2",
        "cellules": [
          {
            "texte": "Karim Haddad"
          },
          {
            "texte": "Directeur"
          },
          {
            "texte": "École des Érables"
          },
          {
            "texte": "Actif",
            "statut": "bon"
          }
        ]
      },
      {
        "id": "exemple-3",
        "cellules": [
          {
            "texte": "Sophie Roy"
          },
          {
            "texte": "Enseignante, 5e année"
          },
          {
            "texte": "École du Fleuve"
          },
          {
            "texte": "Invitée",
            "statut": "attente"
          }
        ]
      },
      {
        "id": "exemple-4",
        "cellules": [
          {
            "texte": "Marc-André Côté"
          },
          {
            "texte": "Parent"
          },
          {
            "texte": "École du Boisé"
          },
          {
            "texte": "Actif",
            "statut": "bon"
          }
        ]
      },
      {
        "id": "exemple-5",
        "cellules": [
          {
            "texte": "Émilie Nguyen"
          },
          {
            "texte": "Relectrice"
          },
          {
            "texte": "Équipe Architect"
          },
          {
            "texte": "Active",
            "statut": "bon"
          }
        ]
      }
    ]
  },
  "schools": {
    "chiffres": [
      {
        "valeur": "20",
        "detail": "14 au Québec"
      },
      {
        "valeur": "186",
        "detail": "23 élèves en moyenne"
      },
      {
        "valeur": "3",
        "detail": "à faire en janvier"
      }
    ],
    "rangees": [
      {
        "id": "exemple-1",
        "cellules": [
          {
            "texte": "École des Érables"
          },
          {
            "texte": "Québec"
          },
          {
            "texte": "340"
          },
          {
            "texte": "15 janvier 2027"
          }
        ]
      },
      {
        "id": "exemple-2",
        "cellules": [
          {
            "texte": "École du Fleuve"
          },
          {
            "texte": "Québec"
          },
          {
            "texte": "512"
          },
          {
            "texte": "20 janvier 2027"
          }
        ]
      },
      {
        "id": "exemple-3",
        "cellules": [
          {
            "texte": "École du Boisé"
          },
          {
            "texte": "Ontario"
          },
          {
            "texte": "275"
          },
          {
            "texte": "28 janvier 2027"
          }
        ]
      },
      {
        "id": "exemple-4",
        "cellules": [
          {
            "texte": "École de la Baie"
          },
          {
            "texte": "Nouveau-Brunswick"
          },
          {
            "texte": "198"
          },
          {
            "texte": "1 septembre 2027"
          }
        ]
      }
    ]
  },
  "games": {
    "chiffres": [
      {
        "valeur": "12",
        "detail": "tous dessinés"
      },
      {
        "valeur": "640",
        "detail": "38 ajoutés ce mois"
      },
      {
        "valeur": "1 180",
        "detail": "62 % faits avec l’IA"
      }
    ],
    "rangees": [
      {
        "id": "exemple-1",
        "cellules": [
          {
            "texte": "Trouver le mot"
          },
          {
            "texte": "Français, sciences"
          },
          {
            "texte": "412"
          },
          {
            "texte": "81 %"
          }
        ]
      },
      {
        "id": "exemple-2",
        "cellules": [
          {
            "texte": "Tour de quiz"
          },
          {
            "texte": "Toutes"
          },
          {
            "texte": "530"
          },
          {
            "texte": "77 %"
          }
        ]
      },
      {
        "id": "exemple-3",
        "cellules": [
          {
            "texte": "Paires"
          },
          {
            "texte": "Français, langues"
          },
          {
            "texte": "318"
          },
          {
            "texte": "84 %"
          }
        ]
      },
      {
        "id": "exemple-4",
        "cellules": [
          {
            "texte": "Marché du tri"
          },
          {
            "texte": "Sciences, grammaire"
          },
          {
            "texte": "264"
          },
          {
            "texte": "79 %"
          }
        ]
      },
      {
        "id": "exemple-5",
        "cellules": [
          {
            "texte": "Pont des phrases"
          },
          {
            "texte": "Français"
          },
          {
            "texte": "190"
          },
          {
            "texte": "68 %"
          }
        ]
      },
      {
        "id": "exemple-6",
        "cellules": [
          {
            "texte": "Bingo"
          },
          {
            "texte": "Toutes"
          },
          {
            "texte": "106"
          },
          {
            "texte": "72 %"
          }
        ]
      },
      {
        "id": "exemple-7",
        "cellules": [
          {
            "texte": "Lettres mélangées"
          },
          {
            "texte": "Orthographe"
          },
          {
            "texte": "148"
          },
          {
            "texte": "83 %"
          }
        ]
      },
      {
        "id": "exemple-8",
        "cellules": [
          {
            "texte": "Cartes mémoire"
          },
          {
            "texte": "Toutes"
          },
          {
            "texte": "94"
          },
          {
            "texte": "88 %"
          }
        ]
      },
      {
        "id": "exemple-9",
        "cellules": [
          {
            "texte": "Texte à trous"
          },
          {
            "texte": "Français, histoire"
          },
          {
            "texte": "71"
          },
          {
            "texte": "74 %"
          }
        ]
      },
      {
        "id": "exemple-10",
        "cellules": [
          {
            "texte": "Frise du temps"
          },
          {
            "texte": "Histoire"
          },
          {
            "texte": "39"
          },
          {
            "texte": "70 %"
          }
        ]
      },
      {
        "id": "exemple-11",
        "cellules": [
          {
            "texte": "Carte à explorer"
          },
          {
            "texte": "Géographie"
          },
          {
            "texte": "22"
          },
          {
            "texte": "76 %"
          }
        ]
      },
      {
        "id": "exemple-12",
        "cellules": [
          {
            "texte": "Enquête en équipe"
          },
          {
            "texte": "Toutes"
          },
          {
            "texte": "14"
          },
          {
            "texte": "69 %"
          }
        ]
      }
    ]
  },
  "review": {
    "chiffres": [
      {
        "valeur": "12",
        "detail": "le plus ancien : 3 jours"
      },
      {
        "valeur": "1 jour",
        "detail": "objectif : 2 jours"
      },
      {
        "valeur": "3",
        "detail": "à lire en premier"
      }
    ],
    "rangees": [
      {
        "id": "exemple-1",
        "cellules": [
          {
            "texte": "Tri : les états de l’eau"
          },
          {
            "texte": "Mélanie Gagnon"
          },
          {
            "texte": "IA, relu"
          },
          {
            "texte": "Exactitude"
          }
        ]
      },
      {
        "id": "exemple-2",
        "cellules": [
          {
            "texte": "Quiz : les provinces du Canada"
          },
          {
            "texte": "David Lavoie"
          },
          {
            "texte": "Manuel"
          },
          {
            "texte": "Exactitude"
          }
        ]
      },
      {
        "id": "exemple-3",
        "cellules": [
          {
            "texte": "Paires : les homophones"
          },
          {
            "texte": "Sophie Roy"
          },
          {
            "texte": "IA, relu"
          },
          {
            "texte": "Orthographe"
          }
        ]
      },
      {
        "id": "exemple-4",
        "cellules": [
          {
            "texte": "Fiche : le corps humain"
          },
          {
            "texte": "Nadia Benali"
          },
          {
            "texte": "Import Word"
          },
          {
            "texte": "Droit des images"
          }
        ]
      },
      {
        "id": "exemple-5",
        "cellules": [
          {
            "texte": "Bingo : les multiples"
          },
          {
            "texte": "Émilie Nguyen"
          },
          {
            "texte": "Manuel"
          },
          {
            "texte": "Niveau"
          }
        ]
      }
    ]
  },
  "ai": {
    "chiffres": [
      {
        "valeur": "1 460",
        "detail": "18 secondes par jeu"
      },
      {
        "valeur": "88 %",
        "detail": "12 % abandonnés"
      },
      {
        "valeur": "62 %",
        "detail": "alerte à 80 %"
      }
    ],
    "rangees": []
  },
  "chal": {
    "chiffres": [
      {
        "valeur": "3",
        "detail": "finale le 31 décembre"
      },
      {
        "valeur": "1 940",
        "detail": "avec accord parental"
      },
      {
        "valeur": "2",
        "detail": "avant la finale"
      }
    ],
    "rangees": [
      {
        "id": "exemple-1",
        "cellules": [
          {
            "texte": "Trouver le mot"
          },
          {
            "texte": "4e année"
          },
          {
            "texte": "31 décembre"
          },
          {
            "texte": "1 score inhabituel",
            "statut": "alerte"
          }
        ]
      },
      {
        "id": "exemple-2",
        "cellules": [
          {
            "texte": "Tour de calcul"
          },
          {
            "texte": "5e année"
          },
          {
            "texte": "31 décembre"
          },
          {
            "texte": "1 double compte possible",
            "statut": "alerte"
          }
        ]
      },
      {
        "id": "exemple-3",
        "cellules": [
          {
            "texte": "Pont des phrases"
          },
          {
            "texte": "3e année"
          },
          {
            "texte": "3 janvier"
          },
          {
            "texte": "Aucune anomalie",
            "statut": "bon"
          }
        ]
      }
    ]
  },
  "pay": {
    "chiffres": [
      {
        "valeur": "1 000",
        "detail": "6 990 $ par mois"
      },
      {
        "valeur": "20",
        "detail": "2 500 $ par mois"
      },
      {
        "valeur": "4",
        "detail": "relance automatique demain"
      }
    ],
    "rangees": [
      {
        "id": "exemple-1",
        "cellules": [
          {
            "texte": "Marc-André Côté"
          },
          {
            "texte": "Famille"
          },
          {
            "texte": "Carte de crédit"
          },
          {
            "texte": "Payé",
            "statut": "bon"
          }
        ]
      },
      {
        "id": "exemple-2",
        "cellules": [
          {
            "texte": "Julie Bergeron"
          },
          {
            "texte": "Famille"
          },
          {
            "texte": "Carte de crédit"
          },
          {
            "texte": "Échec",
            "statut": "alerte"
          }
        ]
      },
      {
        "id": "exemple-3",
        "cellules": [
          {
            "texte": "École de la Baie"
          },
          {
            "texte": "École"
          },
          {
            "texte": "Facture"
          },
          {
            "texte": "Payé",
            "statut": "bon"
          }
        ]
      },
      {
        "id": "exemple-4",
        "cellules": [
          {
            "texte": "Sophie Roy"
          },
          {
            "texte": "Enseignant Pro"
          },
          {
            "texte": "Débit"
          },
          {
            "texte": "En attente",
            "statut": "attente"
          }
        ]
      }
    ]
  },
  "log": {
    "chiffres": [
      {
        "valeur": "0",
        "detail": "depuis 90 jours"
      },
      {
        "valeur": "6",
        "detail": "tous en double vérification"
      },
      {
        "valeur": "2",
        "detail": "réponse sous 30 jours"
      }
    ],
    "rangees": [
      {
        "id": "exemple-1",
        "cellules": [
          {
            "texte": "27 déc., 16 h 42"
          },
          {
            "texte": "Émilie Nguyen"
          },
          {
            "texte": "Jeu approuvé"
          },
          {
            "texte": "Relecture"
          }
        ]
      },
      {
        "id": "exemple-2",
        "cellules": [
          {
            "texte": "27 déc., 15 h 10"
          },
          {
            "texte": "Olivier Morin"
          },
          {
            "texte": "Dossier élève consulté"
          },
          {
            "texte": "Demande du parent"
          }
        ]
      },
      {
        "id": "exemple-3",
        "cellules": [
          {
            "texte": "27 déc., 11 h 05"
          },
          {
            "texte": "Camille Tremblay"
          },
          {
            "texte": "Quota IA modifié"
          },
          {
            "texte": "Offre Pro"
          }
        ]
      },
      {
        "id": "exemple-4",
        "cellules": [
          {
            "texte": "26 déc., 18 h 30"
          },
          {
            "texte": "Olivier Morin"
          },
          {
            "texte": "Compte supprimé"
          },
          {
            "texte": "Demande du parent"
          }
        ]
      }
    ]
  }
};

export const ACCUEIL: Accueil = {
  "graphique": {
    "description": "Les parties jouées par jour passent d'environ 2 100 à 4 600 ce mois-ci, au-dessus du mois précédent",
    "sommet": "4 600 le 25"
  },
  "aTraiter": [
    {
      "nombre": "12",
      "titre": "Contenus à valider",
      "detail": "Le plus ancien attend depuis 3 jours",
      "vue": "review",
      "ton": "jaune"
    },
    {
      "nombre": "2",
      "titre": "Scores de tournoi à vérifier",
      "detail": "Avant la finale du 31 décembre",
      "vue": "chal",
      "ton": "saumon"
    },
    {
      "nombre": "4",
      "titre": "Paiements en échec",
      "detail": "Familles à prévenir",
      "vue": "pay",
      "ton": "saumon"
    },
    {
      "nombre": "3",
      "titre": "Licences à renouveler",
      "detail": "Entre le 15 et le 28 janvier",
      "vue": "schools",
      "ton": "ciel"
    }
  ],
  "parcours": [
    {
      "nom": "Compte créé",
      "nombre": 640
    },
    {
      "nom": "Classe créée",
      "nombre": 512
    },
    {
      "nom": "Premier jeu donné",
      "nombre": 282
    },
    {
      "nom": "Classe active à 30 jours",
      "nombre": 224
    },
    {
      "nom": "Abonnement",
      "nombre": 61
    }
  ],
  "services": [
    {
      "nom": "Jeux et classes",
      "etat": "En service",
      "enService": true
    },
    {
      "nom": "Moteur IA",
      "etat": "En service, 18 s par jeu",
      "enService": true
    },
    {
      "nom": "Paiements",
      "etat": "4 échecs à vérifier",
      "enService": false
    },
    {
      "nom": "Sauvegarde",
      "etat": "Réussie à 3 h",
      "enService": true
    }
  ]
};
