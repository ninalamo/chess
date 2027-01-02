"use client";

import { useEffect, useMemo, useState } from "react";
import {
  PIECE_META,
  PIECE_ORDER,
  POKEMON_OPTIONS,
  POKEMON_PRESETS,
  getPokemonName,
  getPokemonSpriteUrl,
  loadPokemonCatalog,
  type PokemonOption,
} from "@/lib/pokemon";
import type { PieceConfig, PieceKey } from "@/types/game";

interface PokemonPickerProps {
  value: PieceConfig;
  onChange: (next: PieceConfig) => void;
  title?: string;
  accentColor?: "white" | "black";
}

export function PokemonPicker({
  value,
  onChange,
  title = "Customize Your Pokémon Team",
  accentColor = "white",
}: PokemonPickerProps) {
  const [activePiece, setActivePiece] = useState<PieceKey>("p");
  const [options, setOptions] = useState<PokemonOption[]>(POKEMON_OPTIONS);
  const [search, setSearch] = useState("");
  const [generation, setGeneration] = useState("all");
  const [type, setType] = useState("all");
  const [category, setCategory] = useState("all");
  const [visibleCount, setVisibleCount] = useState(120);
  const [previewId, setPreviewId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    loadPokemonCatalog().then((list) => {
      if (active && list.length > 0) {
        setOptions(list);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const getOptionName = (id: number) =>
    options.find((p) => p.id === id)?.name ?? getPokemonName(id);

  const getOptionSprite = (id: number) =>
    options.find((p) => p.id === id)?.spriteUrl ?? getPokemonSpriteUrl(id);

  const handleSelectPokemon = (pokemonId: number) => {
    setPreviewId(pokemonId);
    onChange({
      ...value,
      [activePiece]: pokemonId,
    });
  };

  const typeOptions = useMemo(
    () =>
      Array.from(
        new Set(options.flatMap((pokemon) => pokemon.types ?? []))
      ).sort(),
    [options]
  );

  const categoryOptions = useMemo(
    () =>
      Array.from(
        new Set(options.map((pokemon) => pokemon.category).filter(Boolean))
      ).sort() as string[],
    [options]
  );

  const filteredOptions = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return options.filter((pokemon) => {
      if (
        normalizedSearch &&
        !pokemon.name.toLowerCase().includes(normalizedSearch) &&
        !String(pokemon.id).includes(normalizedSearch)
      ) {
        return false;
      }
      if (
        generation !== "all" &&
        pokemon.generation !== Number(generation)
      ) {
        return false;
      }
      if (type !== "all" && !pokemon.types?.includes(type)) {
        return false;
      }
      if (category !== "all" && pokemon.category !== category) {
        return false;
      }
      return true;
    });
  }, [category, generation, options, search, type]);

  const visibleOptions = filteredOptions.slice(0, visibleCount);
  const previewPokemon =
    options.find((pokemon) => pokemon.id === previewId) ??
    options.find((pokemon) => pokemon.id === value[activePiece]) ??
    options[0];

  const badgeClasses =
    accentColor === "white"
      ? "bg-white text-zinc-900 border border-zinc-400"
      : "bg-zinc-900 text-white border border-zinc-300";

  return (
    <div className="rounded-2xl border-t-4 border-[#4DAD5B] bg-white p-3 shadow-md sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#232323]">{title}</h2>
        <span className="rounded-full bg-[#30A7D7]/15 px-3 py-0.5 text-[11px] font-bold text-[#1B53BA]">
          Select a slot, then pick a Pokémon
        </span>
      </div>

      {/* Piece slots (Trainer Party Bar) */}
      <div className="mb-4 grid grid-cols-3 gap-1.5 sm:gap-2.5 sm:grid-cols-6">
        {PIECE_ORDER.map((piece) => {
          const meta = PIECE_META[piece];
          const selected = activePiece === piece;
          const pokemonId = value[piece];

          return (
            <button
              key={piece}
              type="button"
              onClick={() => {
                setActivePiece(piece);
                setPreviewId(value[piece]);
              }}
              className={`relative flex flex-col items-center rounded-xl border-2 p-1.5 transition duration-150 hover:-translate-y-0.5 sm:p-2.5 ${
                selected
                  ? "border-[#E3350D] bg-[#FFCB05]/20 shadow-sm ring-2 ring-[#FFCB05]/60"
                  : "border-slate-200 bg-[#f7f7f7] hover:border-[#30A7D7]"
              }`}
            >
              <span
                className={`absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold leading-none shadow-sm ${badgeClasses}`}
              >
                {meta.shortLabel}
              </span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getOptionSprite(pokemonId)}
                alt={getOptionName(pokemonId)}
                className="h-12 w-12 object-contain"
                loading="lazy"
              />
              <span className="mt-1 max-w-full truncate text-[10px] font-bold text-[#232323] sm:text-xs">
                {meta.name}
              </span>
              <span className="truncate text-[10px] font-semibold text-[#1B53BA]">
                {getOptionName(pokemonId)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mb-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
            Preset rosters
          </h3>
          <span className="text-[10px] font-semibold text-slate-500">
            Applies all six slots
          </span>
        </div>
        <div className="grid max-h-44 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3">
          {POKEMON_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setPreviewId(preset.config[activePiece]);
                onChange(preset.config);
              }}
              className="flex items-center gap-2 rounded-xl border-2 border-slate-200 bg-[#f7f7f7] p-2 text-left transition hover:-translate-y-0.5 hover:border-[#30A7D7] hover:bg-white"
              title={preset.description}
            >
              <div className="grid shrink-0 grid-cols-3 gap-0.5">
                {PIECE_ORDER.map((piece) => {
                  const pokemonId = preset.config[piece];
                  return (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={piece}
                      src={getPokemonSpriteUrl(pokemonId)}
                      alt=""
                      className="h-7 w-7 object-contain"
                      loading="lazy"
                    />
                  );
                })}
              </div>
              <span className="min-w-0">
                <span className="block truncate text-xs font-extrabold text-slate-800">
                  {preset.name}
                </span>
                <span className="block truncate text-[10px] font-semibold text-slate-500">
                  {preset.description}
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Active piece helper */}
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-1 text-xs text-slate-600">
        <span>
          Picking for{" "}
          <strong className="text-[#E3350D]">
            {PIECE_META[activePiece].name}
          </strong>{" "}
          — {PIECE_META[activePiece].hint}
        </span>
      </div>

      <div className="mb-2.5 grid grid-cols-1 gap-2 sm:grid-cols-4">
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setVisibleCount(120);
          }}
          placeholder="Search name or National Dex #"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#30A7D7]"
        />
        <select
          value={generation}
          onChange={(event) => {
            setGeneration(event.target.value);
            setVisibleCount(120);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          aria-label="Filter by generation"
        >
          <option value="all">All generations</option>
          {Array.from({ length: 9 }, (_, index) => index + 1).map((value) => (
            <option key={value} value={value}>
              Generation {value}
            </option>
          ))}
        </select>
        <select
          value={type}
          onChange={(event) => {
            setType(event.target.value);
            setVisibleCount(120);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs capitalize text-slate-900"
          aria-label="Filter by type"
        >
          <option value="all">All types</option>
          {typeOptions.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
        <select
          value={category}
          onChange={(event) => {
            setCategory(event.target.value);
            setVisibleCount(120);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
          aria-label="Filter by category"
        >
          <option value="all">All categories</option>
          {categoryOptions.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </div>
      <p className="mb-2 text-[11px] font-semibold text-slate-500">
        Showing {visibleOptions.length} of {filteredOptions.length} Pokémon
      </p>

      <div className="grid items-stretch gap-3 lg:grid-cols-[13rem_minmax(0,1fr)]">
        {previewPokemon && (
          <aside
            aria-label="Pokemon Pokedex preview"
            className="relative mx-auto w-full max-w-[13rem] overflow-hidden rounded-2xl border-4 border-[#232323] bg-[#d6e4d8] p-3 shadow-[inset_0_0_0_3px_rgba(255,255,255,0.55),0_8px_18px_rgba(15,23,42,0.16)] lg:max-w-none"
          >
            <div className="mb-2 flex items-center gap-2 border-b-2 border-[#232323]/20 pb-2">
              <span className="h-3 w-3 rounded-full border-2 border-slate-900 bg-[#30A7D7] shadow-[0_0_8px_rgba(48,167,215,0.9)]" />
              <span className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-700">
                Pokedex Entry
              </span>
            </div>
            <div className="mb-2 flex aspect-square items-center justify-center rounded-xl border-2 border-slate-900/20 bg-[#c9dfd3] p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  previewPokemon.spriteUrl ??
                  getPokemonSpriteUrl(previewPokemon.id)
                }
                alt={previewPokemon.name}
                className="h-full w-full object-contain drop-shadow-[0_10px_8px_rgba(15,23,42,0.28)]"
              />
            </div>
            <div className="rounded-lg border-2 border-slate-900/15 bg-slate-950 px-3 py-2 text-white">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#30A7D7]">
                #{String(previewPokemon.id).padStart(4, "0")}
              </p>
              <h3 className="truncate text-base font-black text-white">
                {previewPokemon.name}
              </h3>
              <p className="mt-1 text-[10px] font-semibold text-slate-300">
                {previewPokemon.category ?? "Unknown category"}
              </p>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              <div className="rounded-lg bg-white/80 px-2 py-1.5">
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                  Generation
                </p>
                <p className="text-xs font-extrabold text-slate-900">
                  {previewPokemon.generation ?? "—"}
                </p>
              </div>
              <div className="rounded-lg bg-white/80 px-2 py-1.5">
                <p className="text-[9px] font-black uppercase tracking-wider text-slate-500">
                  Egg Group
                </p>
                <p className="truncate text-xs font-extrabold text-slate-900">
                  {previewPokemon.eggGroups?.join(", ") || "—"}
                </p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {(previewPokemon.types ?? []).map((pokemonType) => (
                <span
                  key={pokemonType}
                  className="rounded-full border border-slate-900/20 bg-white px-2 py-1 text-[10px] font-black capitalize text-slate-800"
                >
                  {pokemonType}
                </span>
              ))}
              {(previewPokemon.types ?? []).length === 0 && (
                <span className="rounded-full border border-slate-900/20 bg-white px-2 py-1 text-[10px] font-black text-slate-800">
                  Unknown type
                </span>
              )}
            </div>
          </aside>
        )}

        <div>
          <div className="grid max-h-56 grid-cols-3 gap-1 overflow-y-auto rounded-xl border-2 border-slate-200 bg-[#f2f2f2] p-1.5 sm:grid-cols-5 sm:gap-1.5 sm:p-2.5 lg:grid-cols-6">
            {visibleOptions.map((pokemon) => {
              const isChosen = value[activePiece] === pokemon.id;
              const isPreviewed = previewPokemon?.id === pokemon.id;
              return (
                <button
                  key={pokemon.id}
                  type="button"
                  onClick={() => handleSelectPokemon(pokemon.id)}
                  title={pokemon.name}
                  className={`flex flex-col items-center rounded-lg border-2 p-1.5 transition hover:scale-105 ${
                    isPreviewed
                      ? "border-[#30A7D7] bg-sky-50 shadow-sm ring-1 ring-[#30A7D7]/50"
                      : isChosen
                      ? "border-[#E3350D] bg-white shadow-sm ring-1 ring-[#FFCB05]"
                      : "border-transparent bg-white/70 hover:border-[#30A7D7] hover:bg-white"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={pokemon.spriteUrl ?? getPokemonSpriteUrl(pokemon.id)}
                    alt={pokemon.name}
                    className="h-10 w-10 object-contain"
                    loading="lazy"
                  />
                  <span className="w-full truncate text-center text-[10px] font-semibold text-[#313131]">
                    {pokemon.name}
                  </span>
                </button>
              );
            })}
          </div>
          {visibleCount < filteredOptions.length && (
            <button
              type="button"
              onClick={() => setVisibleCount((current) => current + 120)}
              className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#30A7D7]"
            >
              Load 120 more
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
