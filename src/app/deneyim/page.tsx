import type {Metadata} from "next";
import {fetchCinemas,fetchFilms} from "@/lib/cineverse/client";
import { listCities } from "@/lib/cineverse/filters";
import SearchWizard from "@/components/SearchWizard";

export const dynamic = "force-dynamic";
export const metadata:Metadata={title:"Sinema geceni planla | Sinema Bileti Alacağım"};

export default async function Experience(){
  const [cinemas,films]=await Promise.all([fetchCinemas().catch(()=>[]),fetchFilms(null).catch(()=>[])]);
  const cities=[...new Set(cinemas.map(c=>c.city))].sort(trSort);
  return <SearchWizard cities={cities} films={films} cinemas={cinemas}/>;
}
