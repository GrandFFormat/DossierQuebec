// Point d'entrée des pages de volet pour la navigation commune (le menu des villes). Un fichier
// à part, sans dépendance extérieure : il s'exécute sans attendre Supabase.
import { enteteVolet } from './navigation.js';

enteteVolet();

// Barre de recherche de l'en-tête (3 déc. 2026) : volets actifs seulement, pas Laval ni Longueuil (en pause).
if (['quebec', 'montreal', 'levis'].includes(document.body.dataset.ville)) import('./recherche-ville.js');
