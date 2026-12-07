"use client";

// Bọc FullCalendar v7 với plugin, ngôn ngữ và giao diện Planmi.
import { forwardRef } from "react";
import FullCalendar, { type CalendarOptions, type CalendarRef } from "@fullcalendar/react";
import classicTheme from "@fullcalendar/react/themes/classic";
import dayGridPlugin from "@fullcalendar/react/daygrid";
import timeGridPlugin from "@fullcalendar/react/timegrid";
import multiMonthPlugin from "@fullcalendar/react/multimonth";
import listPlugin from "@fullcalendar/react/list";
import interactionPlugin from "@fullcalendar/react/interaction";
import viLocale from "@fullcalendar/react/locales/vi";
import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "@fullcalendar/react/themes/classic/palette.css";

const PmCalendar = forwardRef<CalendarRef, CalendarOptions>(function PmCalendar(props, ref) {
  return (
    <div className="pm-calendar">
      <FullCalendar
        ref={ref}
        plugins={[classicTheme, dayGridPlugin, timeGridPlugin, multiMonthPlugin, listPlugin, interactionPlugin]}
        locale={viLocale}
        {...props}
      />
    </div>
  );
});

export default PmCalendar;
