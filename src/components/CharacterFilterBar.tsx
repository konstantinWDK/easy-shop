"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Users, X } from "lucide-react";

export interface CharacterCountItem {
  name: string;
  count: number;
}

interface CharacterFilterBarProps {
  categoryUrl: string;
  characters: CharacterCountItem[];
  selectedCharacter: string;
}

export function CharacterFilterBar({
  categoryUrl,
  characters,
  selectedCharacter,
}: CharacterFilterBarProps) {
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(false);

  if (characters.length === 0) return null;

  const filtered = search.trim()
    ? characters.filter((c) =>
        c.name.toLowerCase().includes(search.trim().toLowerCase())
      )
    : characters;

  const visibleCharacters = expanded || search.trim() ? filtered : filtered.slice(0, 24);

  return (
    <section className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-block bg-brand-600 text-white text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full">
              Filtro de Personajes ({characters.length})
            </span>
            {selectedCharacter && (
              <span className="text-xs font-extrabold text-brand-700">
                Seleccionado: {selectedCharacter}
              </span>
            )}
          </div>
          <h2 className="inline-flex items-center gap-2 text-base sm:text-lg font-black text-slate-900 mt-1">
            <Users className="w-5 h-5 text-brand-600" />
            <span>¡Filtra tus gorras por estilo!</span>
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar personaje (ej. Goku, Spiderman, Luffy...)"
            className="rounded-xl border border-slate-300 px-3.5 py-2 text-xs w-full sm:w-64 focus:outline-none focus:border-brand-500"
          />
          {selectedCharacter && (
            <Link
              href={categoryUrl}
              className="shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-red-50 text-red-700 hover:bg-red-100 text-xs font-extrabold transition"
            >
              <span>Quitar filtro</span>
              <X className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          href={categoryUrl}
          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
            !selectedCharacter
              ? "bg-slate-900 text-white border-slate-900 shadow-sm"
              : "bg-slate-50 text-slate-700 border-slate-200 hover:border-brand-400"
          }`}
        >
          Todos los personajes
        </Link>

        {visibleCharacters.map((char) => {
          const isSelected =
            selectedCharacter.toLowerCase() === char.name.toLowerCase();
          return (
            <Link
              key={char.name}
              href={`${categoryUrl}?personaje=${encodeURIComponent(char.name)}`}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition flex items-center gap-1.5 ${
                isSelected
                  ? "bg-brand-600 text-white border-brand-600 shadow-sm"
                  : "bg-white text-slate-700 border-slate-200 hover:border-brand-500 hover:text-brand-600"
              }`}
            >
              <span>{char.name}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                  isSelected
                    ? "bg-white/25 text-white"
                    : "bg-slate-100 text-slate-500"
                }`}
              >
                {char.count}
              </span>
            </Link>
          );
        })}
      </div>

      {!search.trim() && filtered.length > 24 && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="text-xs font-extrabold text-brand-600 hover:underline"
          >
            {expanded
              ? "▲ Mostrar menos personajes"
              : `▼ Ver los ${filtered.length} personajes disponibles`}
          </button>
        </div>
      )}
    </section>
  );
}

