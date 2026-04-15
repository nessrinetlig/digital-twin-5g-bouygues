import axios from 'axios';

const API = axios.create({
  baseURL: 'http://127.0.0.1:8000',
});

// Sites
export const getSites        = (params) => API.get('/sites/', { params });
export const getSiteStats    = ()        => API.get('/sites/stats');
export const getSite         = (numprj)  => API.get(`/sites/${numprj}`);

// Cellules
export const getCellules     = (params)  => API.get('/cellules/', { params });
export const getCellulesStats= ()        => API.get('/cellules/stats');

// Coverage
export const getCoverageSite = (numprj)  => API.get(`/coverage/site/${numprj}`);
export const getCoverageStats= ()        => API.get('/coverage/stats');

// Optimisation
export const optimizeTilt    = (data)    => API.post('/optimize/tilt', data);
export const getNonExploites = ()        => API.get('/optimize/non-exploites');

export default API;
export const getSitesWithCellules = (params) => API.get('/sites/with-cellules', { params });
// Population
export const getPopulation    = (params) => API.get('/population/communes', { params });
export const getAllPopulation  = ()       => API.get('/population/all');
export const getCouvertureReelle = (numprj) => API.get(`/analyse/couverture-reelle/${numprj}`);
export const getCoverageCarte = (numprj, resolution, lat, lon) => 
  API.get(`/coverage/carte/${numprj}`, { params: { resolution, lat, lon } });