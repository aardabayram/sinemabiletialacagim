import type {Cinema,Film,FormatCombo} from "./types";
import type {HallType} from "./hallTypes";
export interface FilmAvailability {cinemas:Cinema[];publishedDays:string[];}
export interface BrowseSession {cinemaId:string;date:string;time:string;hallTypes:HallType[];format:FormatCombo|null;}
export interface CityAvailability {films:Film[];}
export interface ScheduleAvailability {sessions:BrowseSession[];}
