/** WEBAPP-UI-1 note 2: My plays is part of My Numbers now. An old link lands on the tab (member-build-only route). */
import React from 'react';
import { Redirect } from 'expo-router';

export default function MyPlays() { return <Redirect href={'/numbers' as never} />; }
