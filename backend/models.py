import json
from datetime import datetime
from sqlalchemy import (
    Column, Integer, Text, Float, Date, DateTime, ForeignKey, Boolean
)
from sqlalchemy.orm import relationship
from database import Base
from services.evaluator import _is_non_sightseeing_leg, is_sightseeing_leg
from services.continent_map import get_continent


def _parse_tags(raw):
    if not raw:
        return []
    if isinstance(raw, list):
        return [str(t).strip() for t in raw if str(t).strip()]
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(t).strip() for t in parsed if str(t).strip()]
    except (json.JSONDecodeError, TypeError):
        pass
    return []


class Trip(Base):
    __tablename__ = "trips"

    id = Column(Integer, primary_key=True)
    title = Column(Text, nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)
    traveler_count = Column(Integer, default=1)
    description = Column(Text)
    tagline = Column(Text, default="")
    tags = Column(Text, default="[]")
    is_featured = Column(Boolean, default=False, nullable=False, server_default="0")
    is_public = Column(Boolean, default=True, nullable=False, server_default="1")
    cover_image = Column(Text)
    share_token = Column(Text, unique=True)
    status = Column(Text, default="completed")
    is_deleted = Column(Boolean, default=False, nullable=False, server_default="0")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    legs = relationship("Leg", back_populates="trip", cascade="all, delete-orphan",
                        order_by="Leg.order_index")
    expenses = relationship("Expense", back_populates="trip", cascade="all, delete-orphan")
    evaluation = relationship("TripEvaluation", uselist=False, back_populates="trip")

    def to_dict(self, include_legs=False, include_expenses=False, include_summary=False,
                redact_expense=False):
        d = {
            "id": self.id,
            "title": self.title,
            "start_date": self.start_date.isoformat(),
            "end_date": self.end_date.isoformat(),
            "traveler_count": self.traveler_count,
            "description": self.description,
            "tagline": self.tagline or "",
            "tags": _parse_tags(self.tags),
            "is_featured": bool(self.is_featured),
            "is_public": True if self.is_public is None else bool(self.is_public),
            "cover_image": self.cover_image,
            "share_token": self.share_token,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
        if include_summary:
            legs = self.legs
            seen = []
            valid_countries = []
            valid_cities = []
            valid_continents = []
            for leg in legs:
                label = leg.city if leg.country == "中国" else leg.country
                if not label or label == "[待确认]":
                    continue
                # 与评分系统语义一致：返程终点 / 纯中转 leg 不计入卡片目的地
                if _is_non_sightseeing_leg(leg.to_dict(include_days=True)):
                    continue
                if label not in seen:
                    seen.append(label)
                if leg.country and leg.country != "[待确认]":
                    if leg.country not in valid_countries:
                        valid_countries.append(leg.country)
                    cont = get_continent(leg.country)
                    if cont != "其他" and cont not in valid_continents:
                        valid_continents.append(cont)
                    if leg.city and leg.city != "[待确认]" and leg.city not in valid_cities:
                        valid_cities.append(leg.city)
            d["destination_label"] = " · ".join(seen) if seen else ""
            d["leg_count"] = len(legs)
            d["valid_countries"] = valid_countries
            d["valid_cities"] = valid_cities
            d["valid_continents"] = valid_continents
            d["days_diff"] = max((self.end_date - self.start_date).days, 0)
            d["days_inclusive"] = max((self.end_date - self.start_date).days + 1, 1)
            if not redact_expense:
                d["total_expense"] = sum(e.amount for e in self.expenses)
            d["evaluation_score"] = self.evaluation.overall_score if self.evaluation else None
        if include_legs:
            legs_data = []
            for leg in self.legs:
                ld = leg.to_dict(include_days=True)
                ld["is_sightseeing"] = is_sightseeing_leg(ld)
                legs_data.append(ld)
            d["legs"] = legs_data
        if include_expenses and not redact_expense:
            d["expenses"] = [e.to_dict() for e in self.expenses]
        return d


class Leg(Base):
    __tablename__ = "legs"

    id = Column(Integer, primary_key=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=False)
    order_index = Column(Integer, nullable=False)
    city = Column(Text, nullable=False)
    country = Column(Text, nullable=False)
    start_date = Column(Date, nullable=False)
    end_date = Column(Date, nullable=False)

    trip = relationship("Trip", back_populates="legs")
    days = relationship("TripDay", back_populates="leg", cascade="all, delete-orphan",
                        order_by="TripDay.day_number")
    expenses = relationship("Expense", back_populates="leg")

    def to_dict(self, include_days=False):
        d = {
            "id": self.id,
            "trip_id": self.trip_id,
            "order_index": self.order_index,
            "city": self.city,
            "country": self.country,
            "start_date": self.start_date.isoformat(),
            "end_date": self.end_date.isoformat(),
        }
        if include_days:
            d["days"] = [day.to_dict() for day in self.days]
        return d


class TripDay(Base):
    __tablename__ = "trip_days"

    id = Column(Integer, primary_key=True)
    leg_id = Column(Integer, ForeignKey("legs.id"), nullable=False)
    day_number = Column(Integer, nullable=False)
    date = Column(Date, nullable=False)
    description = Column(Text)
    highlights = Column(Text)
    activities = Column(Text, default="[]")
    transport = Column(Text, default="[]")
    accommodation = Column(Text)

    leg = relationship("Leg", back_populates="days")
    expenses = relationship("Expense", back_populates="trip_day")

    def to_dict(self):
        return {
            "id": self.id,
            "leg_id": self.leg_id,
            "day_number": self.day_number,
            "date": self.date.isoformat(),
            "description": self.description,
            "highlights": self.highlights,
            "activities": json.loads(self.activities) if self.activities else [],
            "transport": json.loads(self.transport) if self.transport else [],
            "accommodation": self.accommodation,
        }


class Expense(Base):
    __tablename__ = "expenses"

    id = Column(Integer, primary_key=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=False)
    leg_id = Column(Integer, ForeignKey("legs.id"), nullable=True)
    trip_day_id = Column(Integer, ForeignKey("trip_days.id"), nullable=True)
    category = Column(Text, nullable=False)
    amount = Column(Float, nullable=False)
    currency = Column(Text, default="CNY")
    description = Column(Text)
    date = Column(Date, nullable=False)

    trip = relationship("Trip", back_populates="expenses")
    leg = relationship("Leg", back_populates="expenses")
    trip_day = relationship("TripDay", back_populates="expenses")

    def to_dict(self):
        return {
            "id": self.id,
            "trip_id": self.trip_id,
            "leg_id": self.leg_id,
            "trip_day_id": self.trip_day_id,
            "category": self.category,
            "amount": self.amount,
            "currency": self.currency,
            "description": self.description,
            "date": self.date.isoformat(),
        }


class TripEvaluation(Base):
    __tablename__ = "trip_evaluations"

    id = Column(Integer, primary_key=True)
    trip_id = Column(Integer, ForeignKey("trips.id"), nullable=False, unique=True)
    overall_score = Column(Integer, nullable=False)
    evaluation_data = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    trip = relationship("Trip", back_populates="evaluation")

    def to_dict(self):
        return {
            "id": self.id,
            "trip_id": self.trip_id,
            "overall_score": self.overall_score,
            "evaluation_data": json.loads(self.evaluation_data) if self.evaluation_data else {},
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(Integer, primary_key=True)
    household_income = Column(Float, default=1600000)
    annual_travel_budget = Column(Float, default=100000)
    family_description = Column(Text, default="夫妻两人")
    display_name = Column(Text, default="Soul")
    bio = Column(Text, default="记录每一次远行，把世界翻成自己的书")
    home_city = Column(Text, default="北京")
    visited_countries_cities = Column(Text, default="{}")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    def to_public_dict(self):
        return {
            "display_name": self.display_name or "Soul",
            "bio": self.bio or "记录每一次远行，把世界翻成自己的书",
            "home_city": self.home_city or "北京",
        }

    def to_dict(self):
        visited = {}
        if self.visited_countries_cities:
            try:
                visited = json.loads(self.visited_countries_cities)
            except json.JSONDecodeError:
                visited = {}
        return {
            "id": self.id,
            "household_income": self.household_income,
            "annual_travel_budget": self.annual_travel_budget,
            "family_description": self.family_description,
            "display_name": self.display_name or "Soul",
            "bio": self.bio or "记录每一次远行，把世界翻成自己的书",
            "home_city": self.home_city or "北京",
            "visited_countries_cities": visited,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class WishlistPlace(Base):
    __tablename__ = "wishlist_places"

    id = Column(Integer, primary_key=True)
    country = Column(Text, nullable=False)
    city = Column(Text, default="")
    continent = Column(Text, default="其他")
    note = Column(Text, default="")
    target_year = Column(Integer, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    def to_dict(self, public_only=False):
        d = {
            "id": self.id,
            "country": self.country,
            "city": self.city or "",
            "continent": self.continent or get_continent(self.country),
            "target_year": self.target_year,
        }
        if not public_only:
            d["note"] = self.note or ""
            d["created_at"] = self.created_at.isoformat() if self.created_at else None
        return d
