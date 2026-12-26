# Datos de terceros

## wordfreq (lista de palabras de Curie)

`src/lib/curie-palabras.ts` es una selección modificada de los datos de frecuencia de
[wordfreq](https://github.com/rspeer/wordfreq) 3.1.1, de Robyn Speer
([doi 10.5281/zenodo.7199437](https://doi.org/10.5281/zenodo.7199437)).

- **Licencia de los datos:** [Creative Commons Atribución-CompartirIgual 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es).
  Ese archivo queda bajo la misma licencia. Quien lo copie o lo cambie tiene que mantenerla y dar estos créditos. El resto del
  repositorio no cambia de licencia.
- **Qué se cambió:** se filtraron las palabras en español por frecuencia y por parecido con las que conoce Curie, y se les
  sacaron las tildes y la frecuencia. Lo hace `scripts/curie-palabras.mjs`.
- **De dónde salen los datos de wordfreq:** Google Books Ngram Viewer (http://books.google.com/ngrams), Leeds Internet Corpus,
  Wikipedia, ParaCrawl, OPUS OpenSubtitles 2018 (http://www.opensubtitles.org/), las listas SUBTLEX de Marc Brysbaert y otros
  (de libre acceso en http://crr.ugent.be/programs-data/subtitle-frequencies) y otras fuentes que nombra su README.

wordfreq no participa en este proyecto ni lo respalda. La app no incluye su código, solo la lista.
