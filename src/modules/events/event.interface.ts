export interface IEvent {
    "id": number;
    "title": string;
    "description": string;
    "category": string;
    "date": string;
    "location": string;
    "total_seats": number;
    "available_seats"?: number;
    "price": number;
    "organizer_id": number;
}